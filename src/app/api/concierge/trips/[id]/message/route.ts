import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { claimsFromVerifiedIdToken, isDimStaff } from "@/lib/dim/admin-auth";
import { addMessage } from "@/lib/concierge/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) return auth.error;
    const claims = claimsFromVerifiedIdToken(auth.idToken);
    const staff = isDimStaff(claims);
    const { id } = await ctx.params;
    const body = (await req.json().catch(() => ({}))) as { text?: string; asAgent?: boolean };
    const sender = staff && body.asAgent ? "agent" : "user";
    const trip = await addMessage(id, sender, String(body.text || ""), auth.uid, staff);
    if (!trip) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    return Response.json({ ok: true, trip });
  } catch (err) {
    const status = (err as { status?: number }).status || 503;
    console.error("[concierge] message", err);
    return Response.json({ ok: false, error: err instanceof Error ? err.message : "unavailable" }, { status });
  }
}
