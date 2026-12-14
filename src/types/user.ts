import type { PlanTier } from "@/config/plans";

export type UserRole = "user" | "admin";

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled" | "expired";

export type AuthProviderId = "password" | "google";

/** Answers collected in the create-account wizard. */
export interface UserOnboarding {
  firstName: string;
  lastName: string;
  country: string;
  acceptedTermsAt: number | null;
  intents: string[];
  industry: string;
  industryOther: string | null;
  heardAbout: string;
  authProvider: AuthProviderId;
  completedAt: number | null;
  /** Set when the first-login product tour / welcome briefing is finished. */
  welcomeCompletedAt: number | null;
}

/**
 * Current usage against the active plan's limits.
 * aiRequests is the AI credit meter. storageBytes is stored data, not a monthly refill.
 * periodResetAt is when aiRequests next returns to zero for an active paid plan.
 */
export interface UserUsage {
  aiRequests: number;
  storageBytes: number;
  periodResetAt: number;
}

/**
 * Document shape for the top-level `users/{uid}` collection.
 * New accounts always set planTier. A null planTier means the document
 * was created before membership existed and is left on its previous access.
 */
export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  planTier: PlanTier | null;
  subscriptionStatus: SubscriptionStatus | null;
  /** Unix timestamp in milliseconds, or null when the account is not on a trial. */
  trialEndsAt: number | null;
  usage: UserUsage;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: number | null;
  /**
   * Unique Dimad Profile # starting at 1000.
   * Assigned by Admin SDK only; never client-minted.
   */
  membershipNumber: number | null;
  createdAt: number;
  updatedAt: number;
  onboarding: UserOnboarding | null;
  /**
   * True when Firestore has no planTier yet.
   * Computed on read. Never written.
   */
  legacyUnmetered: boolean;
}
