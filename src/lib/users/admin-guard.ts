import { NextRequest, NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { claimsFromVerifiedIdToken, isDimStaff } from "@/lib/dim/admin-auth";
import { getAdminDb } from "@/lib/firebase/admin";

export async function requireMembershipAdmin(
  req: NextRequest
): Promise<{ uid: string; idToken: string } | { error: NextResponse }> {
  const auth = await requireFirebaseUser(req);
  if ("error" in auth) return auth;

  const claims = claimsFromVerifiedIdToken(auth.idToken);
  if (isDimStaff(claims)) return auth;

  const snap = await getAdminDb().collection("users").doc(auth.uid).get();
  if (snap.data()?.role === "admin") return auth;

  return { error: NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 }) };
}
