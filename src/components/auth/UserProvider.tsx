"use client";

import { onAuthStateChanged, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { PLANS, type PlanDefinition, type PlanTier } from "@/config/plans";
import { getClientAuth, getClientDb } from "@/lib/firebase/client";
import { hasActiveAccess as accessOpen, isTrialActive as trialOpen, trialDaysRemaining as daysLeft } from "@/lib/users/access";
import { profileFromFirestore } from "@/lib/users/parse";
import type { UserProfile } from "@/types/user";

const STAFF_EMAIL = "admin@dimad.co";

type UserContextValue = {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  isAdmin: boolean;
  planTier: PlanTier | null;
  planConfig: PlanDefinition | null;
  isTrialActive: boolean;
  trialDaysRemaining: number;
  hasActiveAccess: boolean;
  getIdToken: () => Promise<string | null>;
};

const UserContext = createContext<UserContextValue | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const auth = getClientAuth();
    let unsubDoc: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      unsubDoc?.();
      unsubDoc = null;
      setFirebaseUser(user);
      if (!user) {
        setUserProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      unsubDoc = onSnapshot(
        doc(getClientDb(), "users", user.uid),
        (snap) => {
          setUserProfile(snap.exists() ? profileFromFirestore(user.uid, snap.data() as Record<string, unknown>) : null);
          setLoading(false);
        },
        (err) => {
          console.error("User profile subscription failed", err);
          setLoading(false);
        }
      );
    });

    return () => {
      unsubAuth();
      unsubDoc?.();
    };
  }, []);

  const value = useMemo<UserContextValue>(() => {
    const planTier = userProfile?.planTier ?? null;
    const staff = firebaseUser?.email?.toLowerCase() === STAFF_EMAIL;
    const isAdmin = staff || userProfile?.role === "admin";
    return {
      firebaseUser,
      userProfile,
      loading,
      isAdmin,
      planTier,
      planConfig: planTier ? PLANS[planTier] : null,
      isTrialActive: trialOpen(userProfile),
      trialDaysRemaining: daysLeft(userProfile),
      hasActiveAccess: isAdmin || accessOpen(userProfile),
      getIdToken: async () => (firebaseUser ? firebaseUser.getIdToken() : null)
    };
  }, [firebaseUser, userProfile, loading]);

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser(): UserContextValue {
  const ctx = useContext(UserContext);
  if (!ctx) throw new Error("useUser must be used within UserProvider");
  return ctx;
}
