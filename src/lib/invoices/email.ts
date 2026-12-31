import { getAdminDb } from "@/lib/firebase/admin";
import { aurinkoTokenForUser, scheduleEmailWithToken, sendEmailWithToken } from "@/lib/email/sync";

export type InvoiceEmailPayload = {
  invoiceId: string;
  invoiceNumber?: string;
  to: string;
  cc?: string;
  bcc?: string;
  subject: string;
  body: string;
  html?: string;
  payUrl?: string;
};

function jobs() {
  return getAdminDb().collection("invoiceEmailJobs");
}

function invoiceRef(uid: string, invoiceId: string) {
  return getAdminDb().collection("users").doc(uid).collection("invoices").doc(invoiceId);
}

function escapeHtml(value: string) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function invoiceEmailHtml(body: string, payUrl?: string) {
  const text = String(body || "");
  const linked = escapeHtml(text)
    .replace(/\n/g, "<br>")
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#b45309">$1</a>');
  const button = payUrl
    ? `<p style="margin:20px 0 0"><a href="${escapeHtml(payUrl)}" style="display:inline-block;background:#f59e0b;color:#0f172a;text-decoration:none;font-weight:700;font-size:13px;padding:8px 14px;border-radius:999px">Pay Invoice</a></p>`
    : "";
  return `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.65;color:#0f172a">${linked}${button}</div>`;
}

async function markInvoiceRequested(uid: string, invoiceId: string, extra: Record<string, unknown> = {}) {
  const ref = invoiceRef(uid, invoiceId);
  const snap = await ref.get();
  if (!snap.exists) return;
  const current = snap.data() || {};
  const status = String(current.status || "");
  const nextStatus = status === "Draft" || status === "Sent" || !status ? "Payment Requested" : status;
  await ref.set(
    {
      ...extra,
      status: nextStatus,
      emailScheduledAt: "",
      emailSentAt: new Date().toISOString()
    },
    { merge: true }
  );
}

export async function sendInvoiceEmailNow(uid: string, idToken: string, payload: InvoiceEmailPayload) {
  const { token } = await aurinkoTokenForUser(uid, idToken);
  const html = payload.html || invoiceEmailHtml(payload.body, payload.payUrl);
  const sent = await sendEmailWithToken(token, {
    to: payload.to,
    cc: payload.cc,
    bcc: payload.bcc,
    subject: payload.subject,
    body: html,
    bodyType: "html"
  });
  await markInvoiceRequested(uid, payload.invoiceId);
  await jobs().doc(`${uid}_${payload.invoiceId}`).set(
    {
      uid,
      invoiceId: payload.invoiceId,
      status: "sent",
      sentAt: new Date().toISOString()
    },
    { merge: true }
  );
  return sent;
}

export async function scheduleInvoiceEmail(uid: string, idToken: string, payload: InvoiceEmailPayload, sendAt: string) {
  const when = new Date(sendAt);
  if (Number.isNaN(when.getTime())) throw new Error("Choose a valid send time.");
  if (when.getTime() <= Date.now() + 15000) {
    return { mode: "sent" as const, sent: await sendInvoiceEmailNow(uid, idToken, payload) };
  }
  const html = payload.html || invoiceEmailHtml(payload.body, payload.payUrl);
  const job = {
    uid,
    invoiceId: payload.invoiceId,
    invoiceNumber: payload.invoiceNumber || "",
    to: payload.to,
    cc: payload.cc || "",
    bcc: payload.bcc || "",
    subject: payload.subject,
    body: payload.body,
    html,
    payUrl: payload.payUrl || "",
    sendAt: when.toISOString(),
    status: "scheduled",
    mode: "queued",
    draftId: "",
    createdAt: new Date().toISOString(),
    error: ""
  };
  try {
    const { token } = await aurinkoTokenForUser(uid, idToken);
    const scheduled = await scheduleEmailWithToken(token, {
      to: payload.to,
      cc: payload.cc,
      bcc: payload.bcc,
      subject: payload.subject,
      body: html,
      bodyType: "html",
      sendAt: when.toISOString()
    });
    job.mode = "aurinko";
    job.draftId = scheduled.draftId;
  } catch (err) {
    console.warn("Aurinko native schedule unavailable; queued invoice email", uid, err);
  }
  await jobs().doc(`${uid}_${payload.invoiceId}`).set(job, { merge: true });
  await invoiceRef(uid, payload.invoiceId).set(
    {
      emailScheduledAt: when.toISOString(),
      emailScheduleMode: job.mode
    },
    { merge: true }
  );
  return { mode: job.mode, sendAt: when.toISOString(), draftId: job.draftId };
}

async function deliverQueuedJob(job: Record<string, unknown>) {
  const uid = String(job.uid || "");
  const invoiceId = String(job.invoiceId || "");
  if (!uid || !invoiceId) return;
  if (String(job.mode || "") === "aurinko") {
    await markInvoiceRequested(uid, invoiceId);
    return;
  }
  const { token } = await aurinkoTokenForUser(uid, "");
  await sendEmailWithToken(token, {
    to: String(job.to || ""),
    cc: String(job.cc || ""),
    bcc: String(job.bcc || ""),
    subject: String(job.subject || ""),
    body: String(job.html || job.body || ""),
    bodyType: "html"
  });
  await markInvoiceRequested(uid, invoiceId);
}

export async function flushDueInvoiceEmails(uid?: string) {
  const now = Date.now();
  const snap = uid
    ? await jobs().where("uid", "==", uid).get()
    : await jobs().where("status", "==", "scheduled").get();
  const results: Array<{ id: string; ok: boolean; error?: string }> = [];
  for (const doc of snap.docs) {
    const job = doc.data() || {};
    if (String(job.status || "") !== "scheduled") continue;
    const sendAt = new Date(String(job.sendAt || "")).getTime();
    if (!sendAt || sendAt > now) continue;
    try {
      await deliverQueuedJob(job);
      await doc.ref.set({ status: "sent", sentAt: new Date().toISOString(), error: "" }, { merge: true });
      results.push({ id: doc.id, ok: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "send_failed";
      await doc.ref.set({ status: "failed", error: message }, { merge: true });
      results.push({ id: doc.id, ok: false, error: message });
    }
  }
  return { flushed: results.length, results };
}
