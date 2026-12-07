/**
 * Build the static airport list used by AirportAutocomplete.
 * Fetches mwgg/Airports once. That file has a 3-letter IATA code on small fields too,
 * so this keeps only codes OurAirports marks as scheduled service, then writes
 * a minified { iata, name, city, country } file.
 *
 * Usage: npx tsx scripts/build-airports.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const SOURCE = "https://raw.githubusercontent.com/mwgg/Airports/master/airports.json";
const SCHEDULED = "https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv";
const OUT = resolve(process.cwd(), "data/airports.json");
const PUBLIC_OUT = resolve(process.cwd(), "public/data/airports.json");

type SourceAirport = {
  iata?: string;
  name?: string;
  city?: string;
  country?: string;
};

type Airport = {
  iata: string;
  name: string;
  city: string;
  country: string;
};

const IATA = /^[A-Za-z]{3}$/;
const regions = new Intl.DisplayNames(["en"], { type: "region" });

function countryName(code: string) {
  const iso = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(iso)) return code.trim();
  try {
    return regions.of(iso) || iso;
  } catch {
    return iso;
  }
}

function clean(value: unknown) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (ch === "," && !quoted) {
      row.push(cell);
      cell = "";
      continue;
    }
    if ((ch === "\n" || ch === "\r") && !quoted) {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      if (row.some((value) => value.length)) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += ch;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

async function scheduledIataCodes() {
  const response = await fetch(SCHEDULED);
  if (!response.ok) throw new Error(`Scheduled-service list responded ${response.status}`);
  const rows = parseCsv(await response.text());
  const header = rows[0] || [];
  const iataCol = header.indexOf("iata_code");
  const serviceCol = header.indexOf("scheduled_service");
  if (iataCol < 0 || serviceCol < 0) throw new Error("Scheduled-service list is missing iata_code or scheduled_service");
  const codes = new Set<string>();
  for (const row of rows.slice(1)) {
    const iata = clean(row[iataCol]).toUpperCase();
    if (row[serviceCol] === "yes" && IATA.test(iata)) codes.add(iata);
  }
  return codes;
}

async function main() {
  const [response, scheduled] = await Promise.all([fetch(SOURCE), scheduledIataCodes()]);
  if (!response.ok) {
    throw new Error(`Airport source responded ${response.status}`);
  }
  const raw = (await response.json()) as Record<string, SourceAirport>;
  const byIata = new Map<string, Airport>();

  for (const row of Object.values(raw)) {
    const iata = clean(row?.iata).toUpperCase();
    const name = clean(row?.name);
    const city = clean(row?.city);
    const countryCode = clean(row?.country);
    if (!IATA.test(iata) || !scheduled.has(iata) || !name || !city || !countryCode) continue;
    const airport: Airport = { iata, name, city, country: countryName(countryCode) };
    const existing = byIata.get(iata);
    if (!existing || airport.name.length > existing.name.length) byIata.set(iata, airport);
  }

  const airports = [...byIata.values()].sort((a, b) => a.iata.localeCompare(b.iata) || a.city.localeCompare(b.city));
  if (airports.length < 3000 || airports.length > 6000) {
    throw new Error(`Expected a few thousand commercial airports, got ${airports.length}`);
  }

  const json = JSON.stringify(airports);
  for (const file of [OUT, PUBLIC_OUT]) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, json);
  }
  console.log(`Wrote ${airports.length} airports to data/airports.json and public/data/airports.json`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
