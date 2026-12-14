import { isPlanTier } from "@/config/plans";
import { parseMembershipNumber } from "@/lib/users/membership-number";
import type { AuthProviderId, SubscriptionStatus, UserOnboarding, UserProfile, UserRole, UserUsage } from "@/types/user";

const STATUSES: readonly SubscriptionStatus[] = ["trialing", "active", "past_due", "canceled", "expired"];

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function strOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function roleOf(value: unknown): UserRole {
  return value === "admin" ? "admin" : "user";
}

function statusOf(value: unknown): SubscriptionStatus | null {
  return STATUSES.includes(value as SubscriptionStatus) ? (value as SubscriptionStatus) : null;
}

function usageOf(value: unknown): UserUsage {
  const usage = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    aiRequests: num(usage.aiRequests),
    storageBytes: num(usage.storageBytes),
    periodResetAt: num(usage.periodResetAt)
  };
}

function onboardingOf(value: unknown): UserOnboarding | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const provider: AuthProviderId = raw.authProvider === "google" ? "google" : "password";
  const intents = Array.isArray(raw.intents) ? raw.intents.filter((item): item is string => typeof item === "string") : [];
  return {
    firstName: str(raw.firstName),
    lastName: str(raw.lastName),
    country: str(raw.country),
    acceptedTermsAt: typeof raw.acceptedTermsAt === "number" ? raw.acceptedTermsAt : null,
    intents,
    industry: str(raw.industry),
    industryOther: strOrNull(raw.industryOther),
    heardAbout: str(raw.heardAbout),
    authProvider: provider,
    completedAt: typeof raw.completedAt === "number" ? raw.completedAt : null,
    welcomeCompletedAt: typeof raw.welcomeCompletedAt === "number" ? raw.welcomeCompletedAt : null
  };
}

export function profileFromFirestore(uid: string, data: Record<string, unknown> | undefined): UserProfile {
  const source = data || {};
  const planTier = isPlanTier(source.planTier) ? source.planTier : null;
  return {
    uid,
    email: str(source.email),
    displayName: str(source.displayName),
    role: roleOf(source.role),
    planTier,
    subscriptionStatus: statusOf(source.subscriptionStatus),
    trialEndsAt: typeof source.trialEndsAt === "number" ? source.trialEndsAt : null,
    usage: usageOf(source.usage),
    stripeCustomerId: strOrNull(source.stripeCustomerId),
    stripeSubscriptionId: strOrNull(source.stripeSubscriptionId),
    currentPeriodEnd: typeof source.currentPeriodEnd === "number" ? source.currentPeriodEnd : null,
    membershipNumber: parseMembershipNumber(source.membershipNumber),
    createdAt: num(source.createdAt),
    updatedAt: num(source.updatedAt),
    onboarding: onboardingOf(source.onboarding),
    legacyUnmetered: planTier == null
  };
}

/** Profile answers are still required when this membership doc has no completed wizard. */
export function needsOnboarding(profile: Pick<UserProfile, "planTier" | "onboarding" | "legacyUnmetered"> | null): boolean {
  if (!profile) return true;
  if (profile.legacyUnmetered || !profile.planTier) return false;
  return !profile.onboarding?.completedAt;
}

/** First-login welcome tour after the create-account wizard. */
export function needsWelcomeOnboarding(
  profile: Pick<UserProfile, "planTier" | "onboarding" | "legacyUnmetered"> | null
): boolean {
  if (!profile || profile.legacyUnmetered || !profile.planTier) return false;
  if (!profile.onboarding?.completedAt) return false;
  return profile.onboarding.welcomeCompletedAt == null;
}
