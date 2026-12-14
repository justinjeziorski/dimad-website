import { getAdminDb } from "@/lib/firebase/admin";
import { hasActiveAccess } from "@/lib/users/access";
import { profileFromFirestore } from "@/lib/users/parse";
import { meteredUsage, usageLimit, type UsageMetric } from "@/lib/users/usage";
import type { UserUsage } from "@/types/user";

const PAID_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

export class UsageDenied extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "UsageDenied";
    this.status = status;
    this.code = code;
  }
}

/**
 * Server-side usage increment. Clients cannot write `usage` (see firestore.rules).
 * AI requests reset after periodResetAt on an active plan. Storage never resets here.
 */
export async function consumeUsage(uid: string, metric: UsageMetric, amount: number, now = Date.now()) {
  if (!Number.isInteger(amount) || amount < 1) {
    throw new UsageDenied(400, "invalid_amount", "Amount must be a positive integer.");
  }
  if (metric === "aiRequests" && amount > 25) {
    throw new UsageDenied(400, "invalid_amount", "AI usage increments are limited to 25 requests.");
  }
  if (metric === "storageBytes" && amount > 25 * 1024 * 1024) {
    throw new UsageDenied(400, "invalid_amount", "Storage increments are limited to 25 MB.");
  }

  const ref = getAdminDb().collection("users").doc(uid);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new UsageDenied(404, "profile_missing", "Finish creating your account before using this.");
  }

  const profile = profileFromFirestore(uid, snap.data() as Record<string, unknown>);
  if (!hasActiveAccess(profile, now)) {
    throw new UsageDenied(403, "no_active_access", "Your trial or membership is not active.");
  }

  const limit = usageLimit(profile, metric);
  const resetAi =
    metric === "aiRequests" &&
    profile.subscriptionStatus === "active" &&
    profile.usage.periodResetAt > 0 &&
    now >= profile.usage.periodResetAt;

  const used = resetAi ? 0 : meteredUsage(profile, metric, now);
  if (limit != null && used + amount > limit) {
    throw new UsageDenied(402, "usage_cap", "This plan's usage cap has been reached.");
  }

  const nextUsage: UserUsage = {
    aiRequests: profile.usage.aiRequests,
    storageBytes: profile.usage.storageBytes,
    periodResetAt: profile.usage.periodResetAt
  };

  if (metric === "aiRequests") {
    nextUsage.aiRequests = used + amount;
    if (resetAi) {
      nextUsage.periodResetAt =
        profile.currentPeriodEnd && profile.currentPeriodEnd > now ? profile.currentPeriodEnd : now + PAID_PERIOD_MS;
    }
  } else {
    nextUsage.storageBytes = (profile.usage.storageBytes || 0) + amount;
  }

  await ref.update({
    usage: nextUsage,
    updatedAt: now
  });

  return {
    ok: true as const,
    metric,
    used: metric === "aiRequests" ? nextUsage.aiRequests : nextUsage.storageBytes,
    limit,
    usage: nextUsage
  };
}
