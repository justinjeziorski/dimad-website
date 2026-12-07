export type Airport = {
  iata: string;
  name: string;
  city: string;
  country: string;
};

export type FlexibleAirport = {
  flexible: true;
  query: string;
  label: string;
};

export type AirportChoice = Airport | FlexibleAirport;

let dataset: Airport[] | null = null;
let loading: Promise<Airport[]> | null = null;

export function isFlexibleAirport(value: AirportChoice | null | undefined): value is FlexibleAirport {
  return Boolean(value && "flexible" in value && value.flexible);
}

export function airportLabel(airport: Airport) {
  return `${airport.city} (${airport.iata}) — ${airport.name}`;
}

export function flexibleAirportLabel(query: string) {
  return `Any airport in ${query.trim()} / Flexible`;
}

/** Exact IATA first, then city, then airport name. Empty until the query has 2 characters. */
export function searchAirports(airports: Airport[], query: string, limit = 8) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const exact: Airport[] = [];
  const iataPrefix: Airport[] = [];
  const cityExact: Airport[] = [];
  const cityStart: Airport[] = [];
  const cityHit: Airport[] = [];
  const nameStart: Airport[] = [];
  const nameHit: Airport[] = [];
  for (const airport of airports) {
    const iata = airport.iata.toLowerCase();
    const city = airport.city.toLowerCase();
    const name = airport.name.toLowerCase();
    if (iata === q) exact.push(airport);
    else if (iata.startsWith(q)) iataPrefix.push(airport);
    else if (city === q) cityExact.push(airport);
    else if (city.startsWith(q)) cityStart.push(airport);
    else if (city.includes(q)) cityHit.push(airport);
    else if (name.startsWith(q)) nameStart.push(airport);
    else if (name.includes(q)) nameHit.push(airport);
  }
  const byPlace = (a: Airport, b: Airport) => a.city.localeCompare(b.city) || a.iata.localeCompare(b.iata);
  for (const bucket of [exact, iataPrefix, cityExact, cityStart, cityHit, nameStart, nameHit]) bucket.sort(byPlace);
  return [...exact, ...iataPrefix, ...cityExact, ...cityStart, ...cityHit, ...nameStart, ...nameHit].slice(0, limit);
}

/** One static file read. Typing after this stays on the device. */
export function loadAirportDataset() {
  if (dataset) return Promise.resolve(dataset);
  if (!loading) {
    loading = fetch("/data/airports.json")
      .then((response) => {
        if (!response.ok) throw new Error("Airport list did not load");
        return response.json() as Promise<Airport[]>;
      })
      .then((rows) => {
        dataset = Array.isArray(rows) ? rows : [];
        return dataset;
      })
      .catch((error) => {
        loading = null;
        throw error;
      });
  }
  return loading;
}
