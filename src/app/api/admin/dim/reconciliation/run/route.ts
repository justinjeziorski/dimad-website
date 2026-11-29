import { NextRequest } from "next/server";
import { requireDimAdmin } from "@/lib/dim/admin-auth";
import { jsonDimError } from "@/lib/dim/errors";
import { runDimReconciliation } from "@/lib/dim/reconcile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin-triggered reconcile — runs in-process (no CRON_SECRET / self-fetch). */
export async function POST(req: NextRequest) {
  try {
    await requireDimAdmin(req);
    const result = await runDimReconciliation();
    return Response.json(result);
  } catch (err) {
    return jsonDimError(err);
  }
}
