/**
 * Seed two idempotent 1,000 DIM manual deposits for a user (default: admin@dimad.co).
 * Usage: npx tsx scripts/seed-manual-deposits.ts [email]
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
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
  const { getAdminApp } = await import("../src/lib/firebase/admin");
  const { creditDim } = await import("../src/lib/dim/wallet-service");
  const auth = getAuth(getAdminApp());
  const user = await auth.getUserByEmail(email);

  for (const n of [1, 2] as const) {
    const result = await creditDim({
      userId: user.uid,
      amount: 1000,
      type: "DEPOSIT",
      reason: "Manual point deposit",
      idempotencyKey: `manual-point-deposit:${user.uid}:${n}`,
      actor: "seed-manual-deposits"
    });
    console.log(`Deposit ${n}: +${result.amount} → balance ${result.balanceAfter}`);
  }
  console.log(`Done for ${email} (${user.uid})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
