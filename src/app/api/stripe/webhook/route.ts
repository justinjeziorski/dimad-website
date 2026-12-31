import { NextRequest } from "next/server";
import Stripe from "stripe";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import {
  creditInvoiceDeposit,
  finalizeCancellation,
  isStripeConfigured,
  reverseDepositForRefund,
  restoreDisputeWin,
  syncSubscriptionFromStripe
} from "@/lib/dim/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new DimError("STRIPE_NOT_CONFIGURED", "Stripe is not configured", 503);
  return new Stripe(key);
}

export async function POST(req: NextRequest) {
  try {
    if (!isStripeConfigured()) {
      throw new DimError("STRIPE_NOT_CONFIGURED", "Stripe is not configured", 503);
    }
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!secret) throw new DimError("STRIPE_NOT_CONFIGURED", "Missing STRIPE_WEBHOOK_SECRET", 503);

    const raw = await req.text();
    const sig = req.headers.get("stripe-signature") || "";
    const stripe = stripeClient();
    const event = stripe.webhooks.constructEvent(raw, sig, secret);

    const eventRef = getAdminDb().collection("stripeEvents").doc(event.id);
    const existing = await eventRef.get();
    if (existing.exists) {
      return Response.json({ ok: true, duplicate: true });
    }
    await eventRef.set({ type: event.type, createdAt: FieldValue.serverTimestamp() });

    switch (event.type) {
      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice & {
          subscription?: string | { id?: string } | null;
          billing_reason?: string | null;
          amount_paid?: number;
          period_start?: number;
          period_end?: number;
        };
        const uid = String(invoice.metadata?.firebaseUid || "").trim();
        const customerId = typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
        let userId = uid;
        if (!userId && customerId) {
          const subRaw = invoice.subscription;
          const subId = typeof subRaw === "string" ? subRaw : subRaw?.id || null;
          if (subId) {
            const sub = await stripe.subscriptions.retrieve(subId);
            userId = String(sub.metadata?.firebaseUid || "").trim();
            await syncSubscriptionFromStripe(sub);
          }
        }
        if (userId) {
          await creditInvoiceDeposit({
            userId,
            invoiceId: invoice.id,
            billingReason: invoice.billing_reason || null,
            amountPaid: invoice.amount_paid || 0,
            periodStart: invoice.period_start,
            periodEnd: invoice.period_end
          });
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated": {
        await syncSubscriptionFromStripe(event.data.object as Stripe.Subscription);
        break;
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const uid = String(sub.metadata?.firebaseUid || "").trim();
        if (uid) await finalizeCancellation(uid);
        break;
      }
      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge & {
          invoice?: string | { id?: string } | null;
        };
        const uid = String(charge.metadata?.firebaseUid || "").trim();
        const inv = charge.invoice;
        const invoiceId = typeof inv === "string" ? inv : inv?.id || "";
        if (uid && invoiceId) {
          const depositSnap = await getAdminDb()
            .collection("users")
            .doc(uid)
            .collection("dimTransactions")
            .doc(`deposit:${uid}:${invoiceId}`)
            .get();
          const depositAmount = Math.abs(Number(depositSnap.data()?.requestedAmount) || 0);
          await reverseDepositForRefund({
            userId: uid,
            refundId: charge.refunds?.data?.[0]?.id || charge.id,
            depositAmount,
            refundAmount: charge.amount_refunded || 0,
            invoiceAmountPaid: charge.amount || 0
          });
        }
        break;
      }
      case "charge.dispute.created": {
        const dispute = event.data.object as Stripe.Dispute;
        const chargeId = typeof dispute.charge === "string" ? dispute.charge : dispute.charge?.id;
        if (!chargeId) break;
        const charge = (await stripe.charges.retrieve(chargeId)) as Stripe.Charge & {
          invoice?: string | { id?: string } | null;
        };
        const uid = String(charge.metadata?.firebaseUid || "").trim();
        const inv = charge.invoice;
        const invoiceId = typeof inv === "string" ? inv : inv?.id || "";
        if (uid && invoiceId) {
          const depositSnap = await getAdminDb()
            .collection("users")
            .doc(uid)
            .collection("dimTransactions")
            .doc(`deposit:${uid}:${invoiceId}`)
            .get();
          const depositAmount = Math.abs(Number(depositSnap.data()?.requestedAmount) || 0);
          await reverseDepositForRefund({
            userId: uid,
            refundId: dispute.id,
            depositAmount,
            refundAmount: charge.amount || 0,
            invoiceAmountPaid: charge.amount || 0
          });
        }
        break;
      }
      case "charge.dispute.closed": {
        const dispute = event.data.object as Stripe.Dispute;
        if (dispute.status !== "won") break;
        const chargeId = typeof dispute.charge === "string" ? dispute.charge : dispute.charge?.id;
        if (!chargeId) break;
        const charge = await stripe.charges.retrieve(chargeId);
        const uid = String(charge.metadata?.firebaseUid || "").trim();
        if (!uid) break;
        const reversal = await getAdminDb()
          .collection("users")
          .doc(uid)
          .collection("dimTransactions")
          .doc(`reversal:${uid}:${dispute.id}`)
          .get();
        const restored = Math.abs(Number(reversal.data()?.amount) || 0);
        if (restored > 0) {
          await restoreDisputeWin({ userId: uid, disputeId: dispute.id, amount: restored });
        }
        break;
      }
      case "checkout.session.completed": {
        const checkout = event.data.object as Stripe.Checkout.Session;
        const uid = String(checkout.metadata?.firebaseUid || "").trim();
        const invoiceId = String(checkout.metadata?.dimadInvoiceId || "").trim();
        if (checkout.metadata?.kind === "client_invoice" && uid && invoiceId && checkout.payment_status === "paid") {
          const amount = (checkout.amount_total || 0) / 100;
          const invoiceRef = getAdminDb().collection("users").doc(uid).collection("invoices").doc(invoiceId);
          const snap = await invoiceRef.get();
          const current = snap.data() || {};
          const payments = Array.isArray(current.payments) ? current.payments : [];
          const paymentId = String(checkout.payment_intent || checkout.id);
          if (!payments.some((row: { id?: string }) => String(row.id) === paymentId)) {
            payments.push({
              id: paymentId,
              amount,
              at: new Date().toISOString(),
              source: "stripe",
              currency: String(checkout.currency || current.currency || "usd").toUpperCase(),
              stripeEventId: event.id
            });
            const amountPaid = payments.reduce((sum: number, row: { amount?: number }) => sum + Number(row.amount || 0), 0);
            const total = Number(current.total || 0);
            await invoiceRef.set({
              ...current,
              id: invoiceId,
              payments,
              amountPaid,
              status: amountPaid + 0.009 >= total && total > 0 ? "Paid" : "Sent",
              paidAt: amountPaid + 0.009 >= total && total > 0 ? new Date().toISOString().slice(0, 10) : current.paidAt || ""
            }, { merge: true });
          }
        }
        break;
      }
      default:
        break;
    }

    return Response.json({ ok: true });
  } catch (err) {
    return jsonDimError(err);
  }
}
