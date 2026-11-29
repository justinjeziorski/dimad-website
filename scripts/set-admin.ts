/**
 * Grant Firebase custom claim admin:true by email.
 * Usage: npx tsx scripts/set-admin.ts you@example.com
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
  const email = process.argv[2]?.trim();
  if (!email) {
    console.error("Usage: npx tsx scripts/set-admin.ts <email>");
    process.exit(1);
  }
  const { getAdminApp } = await import("../src/lib/firebase/admin");
  const auth = getAuth(getAdminApp());
  const user = await auth.getUserByEmail(email);
  await auth.setCustomUserClaims(user.uid, { ...(user.customClaims || {}), admin: true });
  console.log(`Granted admin:true to ${email} (${user.uid})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
