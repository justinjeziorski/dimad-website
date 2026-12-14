import type { Firestore } from "firebase-admin/firestore";
import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { getAuthUserByEmail } from "@/lib/firebase/auth-admin-rest";
import { dimWalletRef } from "@/lib/dim/paths";
import { requireMembershipAdmin } from "@/lib/users/admin-guard";
import { ensureMembershipNumbersForProfiles } from "@/lib/users/membership-number";
import { profileFromFirestore } from "@/lib/users/parse";
import type { UserProfile } from "@/types/user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type DirectoryUser = {
  uid: string;
  membershipNumber: number | null;
  firstName: string;
  lastName: string;
  email: string;
  country: string;
  planTier: string | null;
  subscriptionStatus: string | null;
  dimBalance: number;
  memberSince: number | null;
  displayName: string;
  role: string;
  createdAt: number;
  onboardingComplete: boolean;
  legacyUnmetered: boolean;
};

function namesFrom(profile: UserProfile) {
  const first = profile.onboarding?.firstName?.trim() || "";
  const last = profile.onboarding?.lastName?.trim() || "";
  if (first || last) return { firstName: first, lastName: last };
  const parts = String(profile.displayName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function memberSinceOf(profile: UserProfile): number | null {
  if (profile.onboarding?.completedAt) return profile.onboarding.completedAt;
  if (profile.createdAt) return profile.createdAt;
  return null;
}

function sortKey(user: DirectoryUser) {
  return `${user.lastName} ${user.firstName} ${user.email}`.trim().toLowerCase();
}

async function readDimBalances(db: Firestore, uids: string[]): Promise<Map<string, number>> {
  const balances = new Map<string, number>();
  const chunkSize = 100;
  for (let i = 0; i < uids.length; i += chunkSize) {
    const chunk = uids.slice(i, i + chunkSize);
    const refs = chunk.map((uid) => dimWalletRef(db, uid));
    const snaps = await db.getAll(...refs);
    snaps.forEach((snap, index) => {
      const uid = chunk[index];
      balances.set(uid, Number(snap.data()?.dimBalance) || 0);
    });
  }
  return balances;
}

export async function GET(req: NextRequest) {
  const auth = await requireMembershipAdmin(req);
  if ("error" in auth) return auth.error;

  const q = (req.nextUrl.searchParams.get("query") || "").trim().toLowerCase();
  const db = getAdminDb();
  const snap = await db.collection("users").get();

  const rawDocs = snap.docs.map((doc) => ({
    id: doc.id,
    data: doc.data() as Record<string, unknown>
  }));

  const numbers = await ensureMembershipNumbersForProfiles(db, rawDocs);
  const balances = await readDimBalances(
    db,
    rawDocs.map((doc) => doc.id)
  );

  const byUid = new Map<string, DirectoryUser>();

  for (const doc of rawDocs) {
    const profile = profileFromFirestore(doc.id, {
      ...doc.data,
      membershipNumber: numbers.get(doc.id) ?? doc.data.membershipNumber
    });
    const { firstName, lastName } = namesFrom(profile);
    byUid.set(doc.id, {
      uid: profile.uid,
      membershipNumber: numbers.get(doc.id) ?? profile.membershipNumber,
      firstName,
      lastName,
      email: profile.email || "",
      country: profile.onboarding?.country || "",
      planTier: profile.role === "admin" ? "admin" : profile.planTier,
      subscriptionStatus: profile.subscriptionStatus,
      dimBalance: balances.get(doc.id) || 0,
      memberSince: memberSinceOf(profile),
      displayName: profile.displayName,
      role: profile.role,
      createdAt: profile.createdAt,
      onboardingComplete: Boolean(profile.onboarding?.completedAt),
      legacyUnmetered: profile.legacyUnmetered
    });
  }

  if (q.includes("@")) {
    const authUser = await getAuthUserByEmail(q).catch(() => null);
    if (authUser?.localId && !byUid.has(authUser.localId)) {
      const extra = await db.collection("users").doc(authUser.localId).get();
      if (extra.exists) {
        const data = extra.data() as Record<string, unknown>;
        const assigned = await ensureMembershipNumbersForProfiles(db, [{ id: extra.id, data }]);
        const profile = profileFromFirestore(extra.id, {
          ...data,
          membershipNumber: assigned.get(extra.id) ?? data.membershipNumber
        });
        const { firstName, lastName } = namesFrom(profile);
        const wallet = await dimWalletRef(db, extra.id).get();
        byUid.set(extra.id, {
          uid: profile.uid,
          membershipNumber: assigned.get(extra.id) ?? profile.membershipNumber,
          firstName,
          lastName,
          email: profile.email || authUser.email || q,
          country: profile.onboarding?.country || "",
          planTier: profile.role === "admin" ? "admin" : profile.planTier,
          subscriptionStatus: profile.subscriptionStatus,
          dimBalance: Number(wallet.data()?.dimBalance) || 0,
          memberSince: memberSinceOf(profile),
          displayName: profile.displayName,
          role: profile.role,
          createdAt: profile.createdAt,
          onboardingComplete: Boolean(profile.onboarding?.completedAt),
          legacyUnmetered: profile.legacyUnmetered
        });
      }
    }
  }

  let users = [...byUid.values()];
  if (q) {
    users = users.filter((user) => {
      const haystack = [
        user.uid,
        user.email,
        user.displayName,
        user.firstName,
        user.lastName,
        user.country,
        user.planTier || "",
        user.membershipNumber != null ? String(user.membershipNumber) : ""
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  users.sort((a, b) => sortKey(a).localeCompare(sortKey(b), undefined, { sensitivity: "base" }));

  return NextResponse.json({
    ok: true,
    users,
    total: users.length,
    capped: false
  });
}
