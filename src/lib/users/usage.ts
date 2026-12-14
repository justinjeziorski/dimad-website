import { PLANS, type PlanTier } from "@/config/plans";
import type { UserProfile } from "@/types/user";

export type UsageMetric = "aiRequests" | "storageBytes";

export class UsageCapError extends Error {
  metric: UsageMetric;
  used: number;
  limit: number;
  planTier: PlanTier | null;

  constructor(metric: UsageMetric, used: number, limit: number, planTier: PlanTier | null) {
    super(`Usage cap reached for ${metric}: ${used} of ${limit}.`);
    this.name = "UsageCapError";
    this.metric = metric;
    this.used = used;
    this.limit = limit;
    this.planTier = planTier;
  }
}

/** AI requests refill when an active plan's period has elapsed. Storage does not. */
export function meteredUsage(profile: UserProfile, metric: UsageMetric, now = Date.now()): number {
  const used = profile.usage?.[metric] ?? 0;
  if (
    metric === "aiRequests" &&
    profile.subscriptionStatus === "active" &&
    profile.usage?.periodResetAt &&
    now >= profile.usage.periodResetAt
  ) {
    return 0;
  }
  return used;
}

export function usageLimit(profile: UserProfile | null | undefined, metric: UsageMetric): number | null {
  if (!profile?.planTier) return null;
  return PLANS[profile.planTier].limits[metric];
}

export function usageRemaining(profile: UserProfile | null | undefined, metric: UsageMetric, now = Date.now()): number | null {
  const limit = usageLimit(profile, metric);
  if (limit == null || !profile) return null;
  return Math.max(0, limit - meteredUsage(profile, metric, now));
}

export function isWithinUsageCap(
  profile: UserProfile | null | undefined,
  metric: UsageMetric,
  additional = 1,
  now = Date.now()
): boolean {
  if (!profile) return false;
  const limit = usageLimit(profile, metric);
  if (limit == null) return true;
  return meteredUsage(profile, metric, now) + additional <= limit;
}

export function assertWithinUsageCap(
  profile: UserProfile | null | undefined,
  metric: UsageMetric,
  additional = 1,
  now = Date.now()
): void {
  if (!profile) throw new UsageCapError(metric, 0, 0, null);
  const limit = usageLimit(profile, metric);
  if (limit == null) return;
  const used = meteredUsage(profile, metric, now);
  if (used + additional > limit) {
    throw new UsageCapError(metric, used, limit, profile.planTier);
  }
}
