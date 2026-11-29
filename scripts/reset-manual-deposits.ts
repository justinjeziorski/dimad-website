/**
 * Wipe dimTransactions for a user and seed exactly two 1,000 DIM manual deposits.
 * Usage: npx tsx scripts/reset-manual-deposits.ts [email]
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { FieldValue } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";

function loadEnvLocal() {
  const p = resolve(process.cwd(), ".env.local");
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([^#=\s]+)\s*=\s*(.*)$/);
    if (!m) continue;
    const key = m[1]!;
    let val = m[2]!.trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  loadEnvLocal();
  const email = (process.argv[2] || "admin@dimad.co").trim();
  const { getAdminApp, getAdminDb } = await import("../src/lib/firebase/admin");
  const { creditDim } = await import("../src/lib/dim/wallet-service");
  const { dimWalletRef } = await import("../src/lib/dim/paths");

  const auth = getAuth(getAdminApp());
  const user = await auth.getUserByEmail(email);
  const uid = user.uid;
  const db = getAdminDb();

  const txns = await db.collection("users").doc(uid).collection("dimTransactions").get();
  console.log(`Clearing ${txns.size} existing transactions for ${email}`);
  for (let i = 0; i < txns.docs.length; i += 400) {
    const batch = db.batch();
    txns.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }

  await dimWalletRef(db, uid).set(
    {
      dimBalance: 0,
      lifetimeEarned: 0,
      lifetimeSpent: 0,
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );

  for (const n of [1, 2] as const) {
    const result = await creditDim({
      userId: uid,
      amount: 1000,
      type: "DEPOSIT",
      reason: "Manual point deposit",
      idempotencyKey: `manual-point-deposit-v2:${uid}:${n}`,
      actor: "reset-manual-deposits"
    });
    console.log(`Deposit ${n}: +${result.amount} → balance ${result.balanceAfter}`);
  }

  const after = await db.collection("users").doc(uid).collection("dimTransactions").get();
  console.log(`Done. ${after.size} ledger entries.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
