import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { getAuthUserByEmail } from "@/lib/firebase/auth-admin-rest";
import { requireMembershipAdmin } from "@/lib/users/admin-guard";
import { profileFromFirestore } from "@/lib/users/parse";
import type { UserProfile } from "@/types/user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function summarize(profile: UserProfile) {
  return {
    uid: profile.uid,
    email: profile.email,
    displayName: profile.displayName,
    role: profile.role,
    planTier: profile.planTier,
    subscriptionStatus: profile.subscriptionStatus,
    trialEndsAt: profile.trialEndsAt,
    currentPeriodEnd: profile.currentPeriodEnd,
    usage: profile.usage,
    stripeCustomerId: profile.stripeCustomerId,
    createdAt: profile.createdAt,
    onboardingComplete: Boolean(profile.onboarding?.completedAt),
    legacyUnmetered: profile.legacyUnmetered
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireMembershipAdmin(req);
  if ("error" in auth) return auth.error;

  const q = (req.nextUrl.searchParams.get("query") || "").trim().toLowerCase();
  const db = getAdminDb();
  const snap = await db.collection("users").limit(200).get();
  const byUid = new Map<string, ReturnType<typeof summarize>>();

  snap.forEach((doc) => {
    const profile = profileFromFirestore(doc.id, doc.data() as Record<string, unknown>);
    byUid.set(doc.id, summarize(profile));
  });

  if (q.includes("@")) {
    const authUser = await getAuthUserByEmail(q).catch(() => null);
    if (authUser?.localId && !byUid.has(authUser.localId)) {
      const extra = await db.collection("users").doc(authUser.localId).get();
      if (extra.exists) {
        byUid.set(extra.id, summarize(profileFromFirestore(extra.id, extra.data() as Record<string, unknown>)));
      } else {
        byUid.set(authUser.localId, summarize(profileFromFirestore(authUser.localId, { email: authUser.email || q, displayName: authUser.displayName || "" })));
      }
    }
  }

  let users = [...byUid.values()];
  if (q) {
    users = users.filter((user) => {
      const haystack = `${user.uid} ${user.email} ${user.displayName}`.toLowerCase();
      return haystack.includes(q);
    });
  }

  users.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return NextResponse.json({ ok: true, users, capped: snap.size >= 200 });
}
