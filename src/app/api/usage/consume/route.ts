import { NextRequest, NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { consumeUsage, UsageDenied } from "@/lib/users/consume-usage";
import type { UsageMetric } from "@/lib/users/usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const METRICS = new Set<UsageMetric>(["aiRequests", "storageBytes"]);

export async function POST(req: NextRequest) {
  const auth = await requireFirebaseUser(req);
  if ("error" in auth) return auth.error;

  let body: { metric?: unknown; amount?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const metric = body.metric;
  const amount = body.amount;
  if (!METRICS.has(metric as UsageMetric) || typeof amount !== "number") {
    return NextResponse.json({ ok: false, error: "invalid_body" }, { status: 400 });
  }

  try {
    const result = await consumeUsage(auth.uid, metric as UsageMetric, amount);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof UsageDenied) {
      return NextResponse.json({ ok: false, error: err.code, message: err.message }, { status: err.status });
    }
    console.error("consume usage failed", err);
    return NextResponse.json({ ok: false, error: "internal" }, { status: 500 });
  }
}
