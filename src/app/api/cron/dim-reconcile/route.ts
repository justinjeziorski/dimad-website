import { NextRequest } from "next/server";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { runDimReconciliation } from "@/lib/dim/reconcile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function assertCron(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) throw new DimError("FORBIDDEN", "CRON_SECRET not configured", 403);
  const header = req.headers.get("authorization") || "";
  if (header !== `Bearer ${secret}`) {
    throw new DimError("FORBIDDEN", "Invalid cron secret", 403);
  }
}

export async function GET(req: NextRequest) {
  try {
    assertCron(req);
    const result = await runDimReconciliation();
    return Response.json(result);
  } catch (err) {
    return jsonDimError(err);
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
