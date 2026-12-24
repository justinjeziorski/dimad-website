/**
 * Idempotent seed of brand/dimad-logo.
 * Usage: npx tsx scripts/seed-brand-logo.ts
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { FieldValue } from "firebase-admin/firestore";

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
  const { getAdminDb } = await import("../src/lib/firebase/admin");
  const { DIMAD_LOGO_DOC_ID, dimadLogoRecord } = await import("../src/lib/brand/logoRecord");
  const record = dimadLogoRecord();
  await getAdminDb()
    .collection("brand")
    .doc(DIMAD_LOGO_DOC_ID)
    .set({ ...record, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  console.log("Seeded brand/" + DIMAD_LOGO_DOC_ID + " (" + record.name + ")");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
