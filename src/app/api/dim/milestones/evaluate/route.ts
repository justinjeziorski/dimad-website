import { NextRequest, NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { evaluateMilestones } from "@/lib/dim/milestones";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  const session = await requireFirebaseUser(req);
  if ("error" in session) {
    return jsonDimError(new DimError("UNAUTHENTICATED", "Authentication required", 401));
  }
  try {
    const result = await evaluateMilestones(session.uid);
    return NextResponse.json({ ok: true, ...result }, { headers: noStore });
  } catch (err) {
    return jsonDimError(err);
  }
}