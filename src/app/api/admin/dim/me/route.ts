import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { claimsFromVerifiedIdToken, isDimStaff } from "@/lib/dim/admin-auth";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { getAdminDb } from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Soft check: signed-in user + admin claim / staff mailbox / Firestore role. */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
    const claims = claimsFromVerifiedIdToken(auth.idToken);
    let isAdmin = isDimStaff(claims);
    if (!isAdmin) {
      const snap = await getAdminDb().collection("users").doc(auth.uid).get();
      isAdmin = snap.data()?.role === "admin";
    }
    return Response.json({
      ok: true,
      isAdmin,
      uid: auth.uid,
      email: claims.email || null
    });
  } catch (err) {
    return jsonDimError(err);
  }
}
