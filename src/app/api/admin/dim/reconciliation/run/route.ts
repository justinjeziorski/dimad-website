import { NextRequest } from "next/server";
import { requireDimAdmin } from "@/lib/dim/admin-auth";
import { jsonDimError } from "@/lib/dim/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Proxies to cron reconcile with CRON_SECRET after admin check. */
export async function POST(req: NextRequest) {
  try {
    await requireDimAdmin(req);
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret) {
      return Response.json({ ok: false, error: "CRON_SECRET missing" }, { status: 500 });
    }
    const url = new URL("/api/cron/dim-reconcile", req.nextUrl.origin);
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` }
    });
    const body = await res.json();
    return Response.json(body, { status: res.status });
  } catch (err) {
    return jsonDimError(err);
  }
}
