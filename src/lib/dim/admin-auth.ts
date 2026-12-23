import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { DimError } from "@/lib/dim/errors";

/** Staff mailboxes allowed without claim (matches dashboard Admin bootstrap). */
const STAFF_EMAILS = new Set(["admin@dimad.co", "dimad.admin@gmail.com"]);

type IdTokenClaims = {
  admin?: boolean;
  email?: string;
  user_id?: string;
  sub?: string;
};

/** Decode JWT payload only after the token has been verified via Identity Toolkit. */
export function claimsFromVerifiedIdToken(idToken: string): IdTokenClaims {
  try {
    const part = String(idToken).split(".")[1] || "";
    const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return JSON.parse(json) as IdTokenClaims;
  } catch {
    return {};
  }
}

export function isDimStaff(claims: IdTokenClaims): boolean {
  const email = String(claims.email || "").toLowerCase();
  return Boolean(claims.admin) || STAFF_EMAILS.has(email);
}

export async function requireDimAdmin(req: NextRequest): Promise<{ uid: string; email: string | null }> {
  const auth = await requireFirebaseUser(req);
  if ("error" in auth) throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
  // Avoid firebase-admin/auth here — on Node 24 it crashes (jose/jwks-rsa ESM).
  // Token was already verified by accounts:lookup in requireFirebaseUser.
  const claims = claimsFromVerifiedIdToken(auth.idToken);
  if (!isDimStaff(claims)) {
    throw new DimError("FORBIDDEN", "Admin claim required", 403);
  }
  return { uid: auth.uid, email: claims.email || null };
}

/** Staff claim, staff mailbox, or Firestore users.role === "admin". */
export async function requireDimAdminAccess(req: NextRequest): Promise<{ uid: string; email: string | null }> {
  const auth = await requireFirebaseUser(req);
  if ("error" in auth) throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
  const claims = claimsFromVerifiedIdToken(auth.idToken);
  if (isDimStaff(claims)) return { uid: auth.uid, email: claims.email || null };
  const { getAdminDb } = await import("@/lib/firebase/admin");
  const snap = await getAdminDb().collection("users").doc(auth.uid).get();
  if (snap.data()?.role === "admin") return { uid: auth.uid, email: claims.email || null };
  throw new DimError("FORBIDDEN", "Admin claim required", 403);
}
