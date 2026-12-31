import { NextRequest, NextResponse } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { flushDueInvoiceEmails, scheduleInvoiceEmail, sendInvoiceEmailNow } from "@/lib/invoices/email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await requireFirebaseUser(req);
  if ("error" in session) return session.error;
  try {
    const body = await req.json();
    const action = String(body.action || "send");
    if (action === "flush") {
      const result = await flushDueInvoiceEmails(session.uid);
      return NextResponse.json({ ok: true, ...result });
    }
    const payload = {
      invoiceId: String(body.invoiceId || "").trim(),
      invoiceNumber: String(body.invoiceNumber || "").trim(),
      to: String(body.to || "").trim(),
      cc: String(body.cc || "").trim(),
      bcc: String(body.bcc || "").trim(),
      subject: String(body.subject || "").trim() || "(No Subject)",
      body: String(body.body || ""),
      html: String(body.html || ""),
      payUrl: String(body.payUrl || "").trim()
    };
    if (!payload.invoiceId) {
      return NextResponse.json({ ok: false, error: "Save the invoice before sending." }, { status: 400 });
    }
    if (!payload.to) {
      return NextResponse.json({ ok: false, error: "Add a recipient before sending." }, { status: 400 });
    }
    if (action === "schedule") {
      const result = await scheduleInvoiceEmail(session.uid, session.idToken, payload, String(body.sendAt || ""));
      return NextResponse.json({ ok: true, ...result });
    }
    const sent = await sendInvoiceEmailNow(session.uid, session.idToken, payload);
    return NextResponse.json({ ok: true, sent });
  } catch (err) {
    const message = err instanceof Error ? err.message : "invoice_email_failed";
    console.error("Invoice email failed", session.uid, message, err);
    return NextResponse.json({ ok: false, error: message }, { status: message.includes("not_connected") ? 401 : 500 });
  }
}
