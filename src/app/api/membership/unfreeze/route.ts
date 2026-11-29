import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { unfreezeMembership } from "@/lib/dim/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
    const membership = await unfreezeMembership(auth.uid);
    return Response.json({ ok: true, membership });
  } catch (err) {
    return jsonDimError(err);
  }
}
