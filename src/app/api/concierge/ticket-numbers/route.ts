import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { allocateTicketId } from "@/lib/concierge/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) return auth.error;
    const id = await allocateTicketId();
    return Response.json({ ok: true, id });
  } catch (err) {
    const status = (err as { status?: number }).status || 503;
    const message = err instanceof Error ? err.message : "unavailable";
    console.error("[concierge] ticket number", err);
    return Response.json({ ok: false, error: message }, { status: status === 400 ? 400 : 503 });
  }
}
