import { getAdminDb } from "@/lib/firebase/admin";

const NUMBER_RE = /^DIM-(\d{4})-(\d{6})$/;

export function formatInvoiceNumber(year: number, sequence: number) {
  return `DIM-${year}-${String(sequence).padStart(6, "0")}`;
}

export function isPlatformInvoiceNumber(value: string) {
  return NUMBER_RE.test(String(value || ""));
}

/** Reserve the next platform-wide invoice number for the current year. */
export async function allocateInvoiceNumber(uid: string) {
  const year = new Date().getFullYear();
  const db = getAdminDb();
  const seqRef = db.collection("invoiceNumberSeq").doc(String(year));

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const number = await db.runTransaction(async (tx) => {
      const snap = await tx.get(seqRef);
      const current = snap.exists ? Number(snap.data()?.next || 0) : 0;
      const next = current + 1;
      if (!Number.isSafeInteger(next) || next < 1 || next > 999999) {
        throw new Error("Invoice number sequence is exhausted for this year.");
      }
      const candidate = formatInvoiceNumber(year, next);
      const numberRef = db.collection("invoiceNumbers").doc(candidate);
      const existing = await tx.get(numberRef);
      tx.set(seqRef, { year, next, updatedAt: new Date().toISOString() }, { merge: true });
      if (existing.exists) return "";
      tx.set(numberRef, {
        number: candidate,
        uid,
        year,
        sequence: next,
        createdAt: new Date().toISOString()
      });
      return candidate;
    });
    if (number) return number;
  }
  throw new Error("Could not reserve a unique invoice number.");
}
