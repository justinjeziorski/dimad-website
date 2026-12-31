import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { requireFirebaseUser } from "@/lib/auth/session";
import { isStripeConfigured } from "@/lib/dim/membership-service";
import { readStripeIntegration } from "@/lib/integrations/stripe/store";
import { stripeAppBase } from "@/lib/integrations/stripe/connect";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("STRIPE_NOT_CONFIGURED");
  return new Stripe(key);
}

export async function POST(req: NextRequest) {
  const session = await requireFirebaseUser(req);
  if ("error" in session) return session.error;
  if (!isStripeConfigured()) {
    return NextResponse.json({ ok: false, error: "Stripe is not configured." }, { status: 503 });
  }
  try {
    const body = (await req.json()) as {
      invoiceId?: string;
      dealId?: string;
      amount?: number;
      currency?: string;
      title?: string;
      customerEmail?: string;
    };
    const invoiceId = String(body.invoiceId || "").trim();
    const amount = Number(body.amount);
    const currency = String(body.currency || "usd").trim().toLowerCase();
    if (!invoiceId || !Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ ok: false, error: "Invoice and amount are required." }, { status: 400 });
    }
    const stripe = stripeClient();
    const connected = await readStripeIntegration(session.uid, session.idToken);
    const origin = stripeAppBase();
    const checkout = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        success_url: `${origin}/dashboard?invoice_paid=1#engagement-workspace`,
        cancel_url: `${origin}/dashboard#engagement-workspace`,
        customer_email: String(body.customerEmail || "").trim() || undefined,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency,
              unit_amount: Math.round(amount * 100),
              product_data: { name: String(body.title || "Invoice payment").slice(0, 120) }
            }
          }
        ],
        metadata: {
          firebaseUid: session.uid,
          dimadInvoiceId: invoiceId,
          dimadDealId: String(body.dealId || ""),
          kind: "client_invoice"
        },
        payment_intent_data: {
          metadata: {
            firebaseUid: session.uid,
            dimadInvoiceId: invoiceId,
            dimadDealId: String(body.dealId || ""),
            kind: "client_invoice"
          }
        },
        managed_payments: { enabled: false }
      } as Stripe.Checkout.SessionCreateParams,
      connected?.stripe_user_id ? { stripeAccount: connected.stripe_user_id } : undefined
    );
    return NextResponse.json({ ok: true, url: checkout.url, id: checkout.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "checkout_failed";
    console.error("Invoice checkout failed", session.uid, message, err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
