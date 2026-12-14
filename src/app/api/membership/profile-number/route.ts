import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { getAdminDb } from "@/lib/firebase/admin";
import { ensureUserMembershipNumber } from "@/lib/users/membership-number";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Assign a unique Dimad Profile # to the signed-in member if missing. */
export async function POST(req: NextRequest) {
  const auth = await requireFirebaseUser(req);
  if ("error" in auth) return auth.error;

  const number = await ensureUserMembershipNumber(getAdminDb(), auth.uid);
  if (number == null) {
    return Response.json({ ok: false, error: "profile_missing" }, { status: 404 });
  }

  return Response.json({ ok: true, membershipNumber: number });
}
