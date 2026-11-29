import { NextRequest } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { DimError, jsonDimError } from "@/lib/dim/errors";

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
    const db = getAdminDb();
    const start = FieldValue.serverTimestamp();
    const wallets = await db.collectionGroup("dim").get();
    const mismatches: Array<Record<string, unknown>> = [];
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

    return Response.json({
      ok: true,
      runId: runRef.id,
      usersChecked,
      mismatchCount: mismatches.length,
      mismatches
    });
  } catch (err) {
    return jsonDimError(err);
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
