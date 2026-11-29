import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";

export type ReconcileMismatch = {
  uid: string;
  expected: { balance: number; lifetimeEarned: number; lifetimeSpent: number };
  actual: { balance: number; lifetimeEarned: number; lifetimeSpent: number };
  difference: { balance: number; lifetimeEarned: number; lifetimeSpent: number };
};

export type ReconcileResult = {
  ok: true;
  runId: string;
  usersChecked: number;
  mismatchCount: number;
  mismatches: ReconcileMismatch[];
};

/** Compare wallet balances to dimTransactions ledger and persist a run record. */
export async function runDimReconciliation(): Promise<ReconcileResult> {
  const db = getAdminDb();
  const start = FieldValue.serverTimestamp();
  const wallets = await db.collectionGroup("dim").get();
  const mismatches: ReconcileMismatch[] = [];
  let usersChecked = 0;

  for (const doc of wallets.docs) {
    if (doc.id !== "wallet") continue;
    const uid = doc.ref.parent.parent?.id;
    if (!uid) continue;
    usersChecked += 1;
    const balance = Number(doc.data().dimBalance) || 0;
    const lifetimeEarned = Number(doc.data().lifetimeEarned) || 0;
    const lifetimeSpent = Number(doc.data().lifetimeSpent) || 0;

    const txns = await db.collection("users").doc(uid).collection("dimTransactions").get();
    let ledgerSum = 0;
    let earned = 0;
    let spent = 0;
    for (const t of txns.docs) {
      const d = t.data();
      const amount = Number(d.amount) || 0;
      const type = String(d.type || "");
      ledgerSum += amount;
      if (type === "DEPOSIT" || type === "CLOCK_IN" || type === "MILESTONE") earned += Math.abs(amount);
      if (type === "REVERSAL") earned -= Math.abs(amount);
      if (type === "SPEND") spent += Math.abs(amount);
      if (type === "REFUND") spent -= Math.abs(amount);
    }

    if (ledgerSum !== balance || earned !== lifetimeEarned || spent !== lifetimeSpent) {
      mismatches.push({
        uid,
        expected: { balance: ledgerSum, lifetimeEarned: earned, lifetimeSpent: spent },
        actual: { balance, lifetimeEarned, lifetimeSpent },
        difference: {
          balance: balance - ledgerSum,
          lifetimeEarned: lifetimeEarned - earned,
          lifetimeSpent: lifetimeSpent - spent
        }
      });
    }
  }

  const runRef = await db.collection("reconciliationRuns").add({
    start,
    finish: FieldValue.serverTimestamp(),
    usersChecked,
    mismatchCount: mismatches.length,
    mismatches
  });

  return {
    ok: true,
    runId: runRef.id,
    usersChecked,
    mismatchCount: mismatches.length,
    mismatches
  };
}
