import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { claimsFromVerifiedIdToken, isDimStaff } from "@/lib/dim/admin-auth";
import { createTrip, listTrips } from "@/lib/concierge/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function session(req: NextRequest) {
  const auth = await requireFirebaseUser(req);
  if ("error" in auth) return auth;
  const claims = claimsFromVerifiedIdToken(auth.idToken);
  return { uid: auth.uid, staff: isDimStaff(claims), email: claims.email || "" };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await session(req);
    if ("error" in auth) return auth.error;
    const trips = await listTrips(auth.uid, auth.staff);
    return Response.json({ ok: true, staff: auth.staff, trips });
  } catch (err) {
    console.error("[concierge] list", err);
    return Response.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await session(req);
    if ("error" in auth) return auth.error;
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const created = await createTrip(auth.uid, { ...body, memberEmail: body.memberEmail || auth.email });
    return Response.json({ ok: true, ...created });
  } catch (err) {
    const status = (err as { status?: number }).status || 503;
    const message = err instanceof Error ? err.message : "unavailable";
    console.error("[concierge] create", err);
    return Response.json({ ok: false, error: message }, { status: status === 400 ? 400 : 503 });
  }
}
