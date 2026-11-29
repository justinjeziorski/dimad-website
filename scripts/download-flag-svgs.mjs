/**
 * Download ISO2 SVG flags for every country in the toolkit into public/flags/.
 * Source: https://flagcdn.com/{code}.svg (Wikimedia-based, free CDN).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const countriesPath = path.join(root, "src/data/city-toolkit/countries.ts");
const outDir = path.join(root, "public/flags");

const source = fs.readFileSync(countriesPath, "utf8");
const codes = [
  ...new Set(
    [...source.matchAll(/iso2:\s*"([A-Z]{2})"/g)].map((m) => m[1].toLowerCase())
  )
].sort();

fs.mkdirSync(outDir, { recursive: true });

const failed = [];
let ok = 0;

for (const code of codes) {
  const dest = path.join(outDir, `${code}.svg`);
  const url = `https://flagcdn.com/${code}.svg`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      failed.push({ code, status: res.status });
      console.error(`FAIL ${code}: HTTP ${res.status}`);
      continue;
    }
    const text = await res.text();
    if (!text.includes("<svg")) {
      failed.push({ code, status: "not-svg" });
      console.error(`FAIL ${code}: response was not SVG`);
      continue;
    }
    fs.writeFileSync(dest, text, "utf8");
    ok += 1;
    console.log(`OK   ${code}.svg`);
  } catch (err) {
    failed.push({ code, status: String(err) });
    console.error(`FAIL ${code}:`, err);
  }
}

console.log(`\nDownloaded ${ok}/${codes.length}`);
if (failed.length) {
  console.error("Failed:", failed);
  process.exitCode = 1;
}
