import { CURATED_CITIES } from "@/data/cities";
import {
  isCountryToolkitFallback,
  resolveCountryToolkit,
  toolkitLinkOrNull
} from "@/data/city-toolkit/resolveCountryToolkit";

export type CityResearchHit = {
  id: string;
  city: string;
  stateOrRegion: string;
  country: string;
};

export type CityResearchToolkit = {
  country: string;
  iso2: string;
  rideshare: string;
  rideshareUrl: string | null;
  foodDelivery: string;
  foodDeliveryUrl: string | null;
  groceryDelivery: string;
  groceryDeliveryUrl: string | null;
  emergencyNumber: string;
  currency: string;
  plugTypes: string;
  nordVpn: boolean;
  safetyWing: boolean;
  airalo: boolean;
  fallback: boolean;
};

function search(query: string): CityResearchHit[] {
  const q = String(query || "").trim().toLowerCase();
  const pool = !q
    ? CURATED_CITIES.slice(0, 12)
    : CURATED_CITIES.filter((entry) => {
        const hay = [entry.city, entry.stateOrRegion, entry.country, ...entry.aliases]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      }).slice(0, 40);
  return pool.map((entry) => ({
    id: entry.id,
    city: entry.city,
    stateOrRegion: entry.stateOrRegion,
    country: entry.country
  }));
}

function cityById(id: string): CityResearchHit | null {
  const entry = CURATED_CITIES.find((item) => item.id === id);
  if (!entry) return null;
  return {
    id: entry.id,
    city: entry.city,
    stateOrRegion: entry.stateOrRegion,
    country: entry.country
  };
}

function toolkit(country: string): CityResearchToolkit {
  const entry = resolveCountryToolkit(country);
  return {
    country: entry.country,
    iso2: entry.iso2,
    rideshare: entry.rideshare,
    rideshareUrl: toolkitLinkOrNull(entry.rideshareUrl),
    foodDelivery: entry.foodDelivery,
    foodDeliveryUrl: toolkitLinkOrNull(entry.foodDeliveryUrl),
    groceryDelivery: entry.groceryDelivery,
    groceryDeliveryUrl: toolkitLinkOrNull(entry.groceryDeliveryUrl),
    emergencyNumber: entry.emergencyNumber,
    currency: entry.currency,
    plugTypes: entry.plugTypes,
    nordVpn: entry.nordVpn,
    safetyWing: entry.safetyWing,
    airalo: entry.airalo,
    fallback: isCountryToolkitFallback(entry)
  };
}

const api = { search, cityById, toolkit };

declare global {
  interface Window {
    DIMAD_CITY_RESEARCH?: typeof api;
  }
}

window.DIMAD_CITY_RESEARCH = api;
