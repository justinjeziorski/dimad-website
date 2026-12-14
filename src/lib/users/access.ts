import type { UserProfile } from "@/types/user";

/** Exact 7-day trial window from the moment the profile is created. */
export const TRIAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

export function isTrialActive(profile: Pick<UserProfile, "subscriptionStatus" | "trialEndsAt"> | null | undefined, now = Date.now()): boolean {
  if (!profile) return false;
  return profile.subscriptionStatus === "trialing" && profile.trialEndsAt != null && now < profile.trialEndsAt;
}

/** Whole days left in the trial. The last partial day counts as 1. Expired trials return 0. */
export function trialDaysRemaining(profile: Pick<UserProfile, "trialEndsAt"> | null | undefined, now = Date.now()): number {
  if (!profile?.trialEndsAt || now >= profile.trialEndsAt) return 0;
  return Math.ceil((profile.trialEndsAt - now) / DAY_MS);
}

/**
 * Access is open only while a trial is still running, or a paid subscription
 * is active and its current period has not ended.
 * Admins and pre-membership documents stay open so existing workspaces are not locked.
 */
export function hasActiveAccess(profile: UserProfile | null | undefined, now = Date.now()): boolean {
  if (!profile) return false;
  if (profile.role === "admin" || profile.legacyUnmetered) return true;
  if (isTrialActive(profile, now)) return true;
  if (profile.subscriptionStatus === "active") {
    return profile.currentPeriodEnd == null || now < profile.currentPeriodEnd;
  }
  return false;
}
