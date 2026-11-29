import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { claimsFromVerifiedIdToken, isDimStaff } from "@/lib/dim/admin-auth";
import { DimError, jsonDimError } from "@/lib/dim/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Soft check: signed-in user + admin claim / staff mailbox from verified ID token. */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
    const claims = claimsFromVerifiedIdToken(auth.idToken);
    return Response.json({
      ok: true,
      isAdmin: isDimStaff(claims),
      uid: auth.uid,
      email: claims.email || null
    });
  } catch (err) {
    return jsonDimError(err);
  }
}
