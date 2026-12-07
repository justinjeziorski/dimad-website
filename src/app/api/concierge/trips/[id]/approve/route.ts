import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { approveTrip } from "@/lib/concierge/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) return auth.error;
    const { id } = await ctx.params;
    const trip = await approveTrip(auth.uid, id);
    if (!trip) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    return Response.json({ ok: true, trip });
  } catch (err) {
    console.error("[concierge] approve", err);
    return Response.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
}
