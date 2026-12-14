/**
 * Browser twin of src/lib/users/ensure-profile.ts, access.ts, and parse.ts.
 * Keep the trial window, privileged fields, and access checks in sync.
 */
import { doc, getDoc, runTransaction, updateDoc } from "firebase/firestore";
import { db } from "/firebase.js";

export const TRIAL_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const PLAN_TIERS = new Set(["trial", "launch", "premium", "sovereign"]);
const STATUSES = new Set(["trialing", "active", "past_due", "canceled", "expired"]);

function num(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function str(value) {
  return typeof value === "string" ? value : "";
}

export function isTrialActive(profile, now = Date.now()) {
  if (!profile) return false;
  return profile.subscriptionStatus === "trialing" && profile.trialEndsAt != null && now < profile.trialEndsAt;
}

export function trialDaysRemaining(profile, now = Date.now()) {
  if (!profile?.trialEndsAt || now >= profile.trialEndsAt) return 0;
  return Math.ceil((profile.trialEndsAt - now) / DAY_MS);
}

export function hasActiveAccess(profile, now = Date.now()) {
  if (!profile) return false;
  if (profile.role === "admin" || profile.legacyUnmetered) return true;
  if (isTrialActive(profile, now)) return true;
  if (profile.subscriptionStatus === "active") {
    return profile.currentPeriodEnd == null || now < profile.currentPeriodEnd;
  }
  return false;
}

export function needsOnboarding(profile) {
  if (!profile) return true;
  if (profile.legacyUnmetered || !profile.planTier) return false;
  return !profile.onboarding?.completedAt;
}

export function needsWelcomeOnboarding(profile) {
  if (!profile || profile.legacyUnmetered || !profile.planTier) return false;
  if (!profile.onboarding?.completedAt) return false;
  return profile.onboarding.welcomeCompletedAt == null;
}

function onboardingOf(value) {
  if (!value || typeof value !== "object") return null;
  return {
    ...value,
    completedAt: typeof value.completedAt === "number" ? value.completedAt : null,
    welcomeCompletedAt: typeof value.welcomeCompletedAt === "number" ? value.welcomeCompletedAt : null
  };
}

function membershipNumberOf(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 1000 ? value : null;
}

export function profileFromData(uid, data) {
  const source = data || {};
  const planTier = PLAN_TIERS.has(source.planTier) ? source.planTier : null;
  const usage = source.usage && typeof source.usage === "object" ? source.usage : {};
  return {
    uid,
    email: str(source.email),
    displayName: str(source.displayName),
    role: source.role === "admin" ? "admin" : "user",
    planTier,
    subscriptionStatus: STATUSES.has(source.subscriptionStatus) ? source.subscriptionStatus : null,
    trialEndsAt: typeof source.trialEndsAt === "number" ? source.trialEndsAt : null,
    usage: {
      aiRequests: num(usage.aiRequests),
      storageBytes: num(usage.storageBytes),
      periodResetAt: num(usage.periodResetAt)
    },
    stripeCustomerId: typeof source.stripeCustomerId === "string" ? source.stripeCustomerId : null,
    stripeSubscriptionId: typeof source.stripeSubscriptionId === "string" ? source.stripeSubscriptionId : null,
    currentPeriodEnd: typeof source.currentPeriodEnd === "number" ? source.currentPeriodEnd : null,
    membershipNumber: membershipNumberOf(source.membershipNumber),
    createdAt: num(source.createdAt),
    updatedAt: num(source.updatedAt),
    onboarding: onboardingOf(source.onboarding),
    legacyUnmetered: planTier == null
  };
}

export function destinationForPlan(search = typeof location !== "undefined" ? location.search : "") {
  const plan = new URLSearchParams(search).get("plan");
  if (plan === "launch" || plan === "premium" || plan === "sovereign") {
    return `/checkout?plan=${encodeURIComponent(plan)}`;
  }
  return "/dashboard";
}

export async function readAccountState(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return { exists: false, needsOnboarding: true, profile: null };
  const profile = profileFromData(uid, snap.data());
  return { exists: true, needsOnboarding: needsOnboarding(profile), profile };
}

function blankTrial(firebaseUser, now) {
  const trialEndsAt = now + TRIAL_WINDOW_MS;
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email || "",
    displayName: firebaseUser.displayName || "",
    role: "user",
    planTier: "trial",
    subscriptionStatus: "trialing",
    trialEndsAt,
    usage: { aiRequests: 0, storageBytes: 0, periodResetAt: trialEndsAt },
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    currentPeriodEnd: null,
    membershipNumber: null,
    createdAt: now,
    updatedAt: now,
    onboarding: null
  };
}

/** Create the 7-day trial document only when users/{uid} is missing. */
export async function ensureUserProfile(firebaseUser) {
  const ref = doc(db, "users", firebaseUser.uid);
  const now = Date.now();
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists()) return profileFromData(firebaseUser.uid, snap.data());
    const profile = blankTrial(firebaseUser, now);
    tx.set(ref, profile);
    return { ...profile, legacyUnmetered: false };
  });
}

export async function saveOnboarding(uid, input) {
  await updateDoc(doc(db, "users", uid), {
    email: input.email,
    displayName: input.displayName,
    updatedAt: Date.now(),
    onboarding: {
      ...input.onboarding,
      welcomeCompletedAt: input.onboarding.welcomeCompletedAt ?? null
    }
  });
}

export async function markWelcomeCompleted(uid) {
  const ref = doc(db, "users", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data() || {};
  const onboarding = data.onboarding && typeof data.onboarding === "object" ? data.onboarding : {};
  await updateDoc(ref, {
    updatedAt: Date.now(),
    onboarding: {
      ...onboarding,
      welcomeCompletedAt: Date.now()
    }
  });
}
