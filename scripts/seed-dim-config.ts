/**
 * Idempotent seed of dimConfig/economy, dimTiers/*, dimMilestones/*.
 * Usage: npx tsx scripts/seed-dim-config.ts
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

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
  const { writeDefaultConfigDocs } = await import("../src/lib/dim/config");
  await writeDefaultConfigDocs();
  console.log("Seeded dimConfig/economy, dimTiers/*, dimMilestones/*");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
