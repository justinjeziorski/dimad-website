import { NextRequest } from "next/server";
import { requireDimAdmin } from "@/lib/dim/admin-auth";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { acceptTrip } from "@/lib/concierge/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireDimAdmin(req);
    const { id } = await ctx.params;
    const body = (await req.json().catch(() => ({}))) as { conciergeName?: string };
    const result = await acceptTrip(admin.uid, admin.email, id, body.conciergeName);
    if (!result) throw new DimError("NOT_FOUND", "Trip not found", 404);
    return Response.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof DimError) return jsonDimError(err);
    console.error("[concierge] accept", err);
    return Response.json({ ok: false, error: "unavailable" }, { status: 503 });
  }
}
