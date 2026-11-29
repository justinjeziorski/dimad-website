import { NextRequest, NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { clockIn } from "@/lib/dim/clock-service";
import { DimError, jsonDimError } from "@/lib/dim/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  const session = await requireFirebaseUser(req);
  if ("error" in session) {
    return jsonDimError(new DimError("UNAUTHENTICATED", "Authentication required", 401));
  }
  try {
    const body = (await req.json().catch(() => ({}))) as { timeZone?: string };
    const timeZone = String(body.timeZone || "").trim();
    const result = await clockIn({ userId: session.uid, timeZone });
    return NextResponse.json({ ok: true, ...result }, { headers: noStore });
  } catch (err) {
    return jsonDimError(err);
  }
}