import { NextRequest, NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { allocateInvoiceNumber } from "@/lib/invoices/numbers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await requireFirebaseUser(req);
  if ("error" in session) return session.error;
  try {
    const number = await allocateInvoiceNumber(session.uid);
    return NextResponse.json({ ok: true, number });
  } catch (err) {
    const message = err instanceof Error ? err.message : "invoice_number_failed";
    console.error("Invoice number allocation failed", session.uid, message, err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
