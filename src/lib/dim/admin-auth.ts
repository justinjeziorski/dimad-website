import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { getAdminApp } from "@/lib/firebase/admin";
import { getAuth } from "firebase-admin/auth";
import { DimError } from "@/lib/dim/errors";

export async function requireDimAdmin(req: NextRequest): Promise<{ uid: string }> {
  const auth = await requireFirebaseUser(req);
  if ("error" in auth) throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
  const decoded = await getAuth(getAdminApp()).getUser(auth.uid);
  if (!decoded.customClaims?.admin) {
    throw new DimError("FORBIDDEN", "Admin claim required", 403);
  }
  return { uid: auth.uid };
}
