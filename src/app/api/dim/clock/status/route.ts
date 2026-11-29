import { NextRequest, NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { getClockStatus } from "@/lib/dim/clock-service";
import { DimError, jsonDimError } from "@/lib/dim/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const session = await requireFirebaseUser(req);
  if ("error" in session) {
    return jsonDimError(new DimError("UNAUTHENTICATED", "Authentication required", 401));
  }
  try {
    const timeZone = req.nextUrl.searchParams.get("timeZone") || undefined;
    const status = await getClockStatus({ userId: session.uid, timeZone });
    return NextResponse.json({ ok: true, ...status }, { headers: noStore });
  } catch (err) {
    return jsonDimError(err);
  }
}