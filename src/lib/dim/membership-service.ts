import { FieldValue } from "firebase-admin/firestore";
import Stripe from "stripe";
import { getAdminDb } from "@/lib/firebase/admin";
import { loadDimConfig, getTier } from "@/lib/dim/config";
import { DimError } from "@/lib/dim/errors";
import {
  dimClockStateRef,
  dimMembershipRef,
  dimWalletRef,
  userRef
} from "@/lib/dim/paths";
import type { MembershipDoc } from "@/lib/dim/types";
import { creditDim, reverseDim, adjustDim } from "@/lib/dim/wallet-service";

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new DimError("STRIPE_NOT_CONFIGURED", "Stripe is not configured", 503);
  return new Stripe(key);
}

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export async function getMembership(userId: string): Promise<MembershipDoc> {
  const snap = await dimMembershipRef(getAdminDb(), userId).get();
  if (!snap.exists) {
    return {
      tierKey: "free",
      status: "none",
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      freezeStartedAt: null,
      freezeEndsAt: null,
      updatedAt: null
    };
  }
  return snap.data() as MembershipDoc;
}

export async function upsertMembership(
  userId: string,
  patch: Partial<MembershipDoc>
): Promise<void> {
  await dimMembershipRef(getAdminDb(), userId).set(
    { ...patch, updatedAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
}

function mapStripeStatus(sub: Stripe.Subscription): MembershipDoc["status"] {
  if (sub.pause_collection) return "frozen";
  if (sub.cancel_at_period_end) return "canceling";
  if (sub.status === "trialing") return "trialing";
  if (sub.status === "active") return "active";
  if (sub.status === "past_due" || sub.status === "unpaid") return "past_due";
  return "none";
}

export async function syncSubscriptionFromStripe(sub: Stripe.Subscription): Promise<void> {
  const uid = String(sub.metadata?.firebaseUid || "").trim();
  if (!uid) return;

  const config = await loadDimConfig();
  const priceId = sub.items.data[0]?.price?.id || null;
  const tier =
    config.tiers.find((t) => t.stripePriceId && t.stripePriceId === priceId) ||
    config.tiers.find((t) => t.tierKey === "free")!;

  const subAny = sub as Stripe.Subscription & {
    current_period_start?: number;
    current_period_end?: number;
  };
  const periodStart = Number(subAny.current_period_start) || 0;
  const periodEnd = Number(subAny.current_period_end) || 0;

  await upsertMembership(uid, {
    tierKey: tier.tierKey,
    status: mapStripeStatus(sub),
    stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer?.id || null,
    stripeSubscriptionId: sub.id,
    currentPeriodStart: periodStart ? new Date(periodStart * 1000).toISOString() : null,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
    freezeStartedAt: sub.pause_collection ? new Date().toISOString() : null,
    freezeEndsAt: null
  });
}

export async function creditInvoiceDeposit(params: {
  userId: string;
  invoiceId: string;
  billingReason: string | null;
  amountPaid: number;
  periodStart?: number;
  periodEnd?: number;
  previousTierKey?: string | null;
}): Promise<void> {
  if (params.amountPaid <= 0) return;
  const config = await loadDimConfig();
  const membership = await getMembership(params.userId);
  const tier = getTier(config, String(membership.tierKey || "free"));
  const key = `deposit:${params.userId}:${params.invoiceId}`;
  const reason = params.billingReason || "subscription";

  if (reason === "subscription_create" || reason === "subscription_cycle") {
    if (tier.monthlyDeposit <= 0) return;
    await creditDim({
      userId: params.userId,
      amount: tier.monthlyDeposit,
      type: "DEPOSIT",
      idempotencyKey: key,
      reason: `Monthly deposit (${tier.label})`,
      referenceType: "stripe_invoice",
      referenceId: params.invoiceId,
      actor: "system"
    });
    return;
  }

  if (reason === "subscription_update") {
    const prev = getTier(config, params.previousTierKey || "free");
    if (tier.rank <= prev.rank) return;
    let amount = 0;
    const mode = config.economy.upgradeDepositMode;
    if (mode === "full") amount = tier.monthlyDeposit;
    else if (mode === "difference") amount = Math.max(0, tier.monthlyDeposit - prev.monthlyDeposit);
    else if (mode === "prorated" && params.periodStart && params.periodEnd) {
      const now = Date.now() / 1000;
      const frac = Math.max(0, Math.min(1, (params.periodEnd - now) / (params.periodEnd - params.periodStart)));
      amount = Math.floor(tier.monthlyDeposit * frac);
    } else if (mode === "none") amount = 0;
    if (amount <= 0) return;
    await creditDim({
      userId: params.userId,
      amount,
      type: "DEPOSIT",
      idempotencyKey: key,
      reason: `Upgrade deposit (${tier.label})`,
      referenceType: "stripe_invoice",
      referenceId: params.invoiceId,
      actor: "system"
    });
  }
}

export async function reverseDepositForRefund(params: {
  userId: string;
  refundId: string;
  depositAmount: number;
  refundAmount: number;
  invoiceAmountPaid: number;
}): Promise<void> {
  if (params.invoiceAmountPaid <= 0 || params.depositAmount <= 0) return;
  const amount = Math.floor(
    (params.depositAmount * params.refundAmount) / params.invoiceAmountPaid
  );
  if (amount <= 0) return;
  await reverseDim({
    userId: params.userId,
    amount,
    idempotencyKey: `reversal:${params.userId}:${params.refundId}`,
    reason: "Stripe refund",
    referenceId: params.refundId
  });
}

export async function freezeMembership(userId: string): Promise<MembershipDoc> {
  const membership = await getMembership(userId);
  if (membership.status !== "active" || !membership.stripeSubscriptionId) {
    throw new DimError("FORBIDDEN", "Only active subscriptions can be frozen", 403);
  }
  const config = await loadDimConfig();
  const stripe = getStripe();
  const ends = new Date();
  ends.setMonth(ends.getMonth() + config.economy.maxFreezeMonths);
  const resumesAt = Math.floor(ends.getTime() / 1000);

  await stripe.subscriptions.update(membership.stripeSubscriptionId, {
    pause_collection: { behavior: "keep_as_draft", resumes_at: resumesAt }
  });

  const patch: Partial<MembershipDoc> = {
    status: "frozen",
    freezeStartedAt: new Date().toISOString(),
    freezeEndsAt: ends.toISOString()
  };
  await upsertMembership(userId, patch);
  return { ...membership, ...patch };
}

export async function unfreezeMembership(userId: string): Promise<MembershipDoc> {
  const membership = await getMembership(userId);
  if (membership.status !== "frozen" || !membership.stripeSubscriptionId) {
    throw new DimError("FORBIDDEN", "Membership is not frozen", 403);
  }
  const stripe = getStripe();
  await stripe.subscriptions.update(membership.stripeSubscriptionId, {
    pause_collection: ""
  } as Stripe.SubscriptionUpdateParams);

  const patch: Partial<MembershipDoc> = {
    status: "active",
    freezeStartedAt: null,
    freezeEndsAt: null
  };
  await upsertMembership(userId, patch);
  return { ...membership, ...patch };
}

export async function cancelMembership(userId: string): Promise<MembershipDoc> {
  const membership = await getMembership(userId);
  if (!membership.stripeSubscriptionId) {
    throw new DimError("FORBIDDEN", "No subscription to cancel", 403);
  }
  if (membership.status === "none") {
    throw new DimError("FORBIDDEN", "No active membership", 403);
  }
  const stripe = getStripe();
  await stripe.subscriptions.update(membership.stripeSubscriptionId, {
    cancel_at_period_end: true
  });
  const patch: Partial<MembershipDoc> = {
    status: "canceling",
    cancelAtPeriodEnd: true
  };
  await upsertMembership(userId, patch);
  return { ...membership, ...patch };
}

export async function finalizeCancellation(uid: string): Promise<void> {
  const db = getAdminDb();
  const walletSnap = await dimWalletRef(db, uid).get();
  const balance = Number(walletSnap.data()?.dimBalance) || 0;
  const lifetimeEarned = Number(walletSnap.data()?.lifetimeEarned) || 0;
  const lifetimeSpent = Number(walletSnap.data()?.lifetimeSpent) || 0;

  await db.collection("adminAuditLog").add({
    type: "cancellation_tombstone",
    uid,
    finalBalance: balance,
    lifetimeEarned,
    lifetimeSpent,
    createdAt: FieldValue.serverTimestamp()
  });

  const root = userRef(db, uid);
  const subcols = [
    "dimTransactions",
    "clockSessions",
    "clockDays",
    "clockMonths",
    "milestoneClaims"
  ] as const;

  for (const name of subcols) {
    const snap = await root.collection(name).get();
    const batchSize = 400;
    for (let i = 0; i < snap.docs.length; i += batchSize) {
      const batch = db.batch();
      snap.docs.slice(i, i + batchSize).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }

  await Promise.all([
    dimWalletRef(db, uid).delete().catch(() => undefined),
    dimMembershipRef(db, uid).delete().catch(() => undefined),
    dimClockStateRef(db, uid).delete().catch(() => undefined)
  ]);
}

export async function restoreDisputeWin(params: {
  userId: string;
  disputeId: string;
  amount: number;
}): Promise<void> {
  if (params.amount <= 0) return;
  await adjustDim({
    userId: params.userId,
    amount: params.amount,
    reason: "Dispute won — restore deposit",
    adminUid: "system",
    idempotencyKey: `dispute-restore:${params.userId}:${params.disputeId}`
  });
}
