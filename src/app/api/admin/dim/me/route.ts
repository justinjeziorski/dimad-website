import { NextRequest } from "next/server";
import { getAuth } from "firebase-admin/auth";
import { requireFirebaseUser } from "@/lib/auth/session";
import { getAdminApp } from "@/lib/firebase/admin";
import { DimError, jsonDimError } from "@/lib/dim/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Soft check: signed-in user + whether custom claim admin:true is set. */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
    const user = await getAuth(getAdminApp()).getUser(auth.uid);
    const isAdmin = Boolean(user.customClaims?.admin);
    return Response.json({
      ok: true,
      isAdmin,
      uid: auth.uid,
      email: user.email || null
    });
  } catch (err) {
    return jsonDimError(err);
  }
}
