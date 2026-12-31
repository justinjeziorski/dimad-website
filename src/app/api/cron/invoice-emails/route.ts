import { NextRequest } from "next/server";
import { flushDueInvoiceEmails } from "@/lib/invoices/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function assertCron(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) throw new Error("CRON_SECRET not configured");
  const header = req.headers.get("authorization") || "";
  if (header !== `Bearer ${secret}`) throw new Error("Invalid cron secret");
}

export async function GET(req: NextRequest) {
  try {
    assertCron(req);
    const result = await flushDueInvoiceEmails();
    return Response.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "cron_failed";
    return Response.json({ ok: false, error: message }, { status: 403 });
  }
}
