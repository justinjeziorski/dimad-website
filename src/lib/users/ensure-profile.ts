"use client";

import type { User } from "firebase/auth";
import { doc, runTransaction, updateDoc } from "firebase/firestore";
import { getClientDb } from "@/lib/firebase/client";
import { TRIAL_WINDOW_MS } from "@/lib/users/access";
import { needsOnboarding, profileFromFirestore } from "@/lib/users/parse";
import type { UserOnboarding, UserProfile } from "@/types/user";

export { needsOnboarding };

function trialProfile(firebaseUser: User, now: number): Omit<UserProfile, "legacyUnmetered"> {
  const trialEndsAt = now + TRIAL_WINDOW_MS;
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email || "",
    displayName: firebaseUser.displayName || "",
    role: "user",
    planTier: "trial",
    subscriptionStatus: "trialing",
    trialEndsAt,
    usage: {
      aiRequests: 0,
      storageBytes: 0,
      periodResetAt: trialEndsAt
    },
    stripeCustomerId: null,
    stripeSubscriptionId: null,
    currentPeriodEnd: null,
    membershipNumber: null,
    createdAt: now,
    updatedAt: now,
    onboarding: null
  };
}

/**
 * Create users/{uid} as a 7-day Premium trial when it does not exist.
 * Existing documents are returned unchanged — including pre-membership docs.
 * Role, paid tiers, and a trial longer than 7 days are rejected by security rules.
 */
export async function ensureUserProfile(firebaseUser: User): Promise<UserProfile> {
  const db = getClientDb();
  const ref = doc(db, "users", firebaseUser.uid);
  const now = Date.now();

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists()) {
      return profileFromFirestore(firebaseUser.uid, snap.data() as Record<string, unknown>);
    }
    const profile = trialProfile(firebaseUser, now);
    tx.set(ref, profile);
    return { ...profile, legacyUnmetered: false };
  });
}

export async function saveOnboarding(
  uid: string,
  input: {
    email: string;
    displayName: string;
    onboarding: UserOnboarding;
  }
): Promise<void> {
  const ref = doc(getClientDb(), "users", uid);
  await updateDoc(ref, {
    email: input.email,
    displayName: input.displayName,
    updatedAt: Date.now(),
    onboarding: input.onboarding
  });
}
