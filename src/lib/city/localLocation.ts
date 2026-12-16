/** Persisted “your city” location for the dashboard header (separate from world clocks). */

export const LOCAL_LOCATION_KEY = "dimad_local_location_v1";
export const LOCATION_SERVICES_KEY = "dimad_location_services_enabled";

export function readLocationServicesEnabled(): boolean {
  try {
    const v = localStorage.getItem(LOCATION_SERVICES_KEY);
    if (v === "0" || v === "false") return false;
    if (v === "1" || v === "true") return true;
  } catch {
    /* ignore */
  }
  return true;
}

export function writeLocationServicesEnabled(on: boolean): void {
  try {
    localStorage.setItem(LOCATION_SERVICES_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export type LocalLocation = {
  /** Programmed/canonical hub city for weather, clock, toolkit anchors */
  city: string;
  /** Exact place shown in the greeting (may differ from hub under geolocation) */
  greetingPlaceName?: string;
  country: string;
  stateOrRegion?: string;
  tz_id: string;
  lat: number;
  lon: number;
  curatedCityId?: string | null;
  helloOverride?: string | null;
  source?: "geolocation" | "manual";
  /** true when user manually pinned a city */
  pinned?: boolean;
  updatedAt?: number;
};

export const DEFAULT_LOCAL_LOCATION: LocalLocation = {
  city: "New York",
  country: "United States",
  tz_id: "America/New_York",
  lat: 40.7128,
  lon: -74.006,
  greetingPlaceName: "New York",
  pinned: false,
  source: "manual"
};

const PLACEHOLDER_CITIES = new Set(["", "your city", "unknown", "null", "undefined"]);

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Never show placeholder city labels in greetings or header chips. */
export function isPlaceholderCity(value: unknown): boolean {
  const city = String(value || "").trim().toLowerCase();
  return PLACEHOLDER_CITIES.has(city);
}

export function cityFromTimezone(tz?: string | null): string {
  const zone = String(tz || browserTimeZone()).trim();
  if (!zone) return DEFAULT_LOCAL_LOCATION.city;
  const overrides: Record<string, string> = {
    "Asia/Yerevan": "Yerevan",
    "Asia/Ho_Chi_Minh": "Ho Chi Minh City",
    "Asia/Saigon": "Ho Chi Minh City",
    "Asia/Calcutta": "Kolkata",
    "Asia/Katmandu": "Kathmandu",
    "America/Argentina/Buenos_Aires": "Buenos Aires",
    "America/Indiana/Indianapolis": "Indianapolis",
    "Pacific/Auckland": "Auckland",
    "America/New_York": "New York",
    "America/Los_Angeles": "Los Angeles",
    "America/Chicago": "Chicago",
    "Europe/London": "London",
    "Europe/Paris": "Paris"
  };
  if (overrides[zone]) return overrides[zone];
  const part = zone.split("/").pop() || DEFAULT_LOCAL_LOCATION.city;
  return part.replace(/_/g, " ").trim() || DEFAULT_LOCAL_LOCATION.city;
}

function fallbackFromTimezone(tz?: string | null): LocalLocation {
  const zone = String(tz || browserTimeZone()).trim() || DEFAULT_LOCAL_LOCATION.tz_id;
  if (zone === "Asia/Yerevan") {
    return {
      city: "Yerevan",
      greetingPlaceName: "Yerevan",
      country: "Armenia",
      tz_id: zone,
      lat: 40.18,
      lon: 44.5,
      pinned: false
    };
  }
  const city = cityFromTimezone(zone);
  return {
    ...DEFAULT_LOCAL_LOCATION,
    city,
    greetingPlaceName: city,
    tz_id: zone
  };
}

/**
 * Display name for Hello, {city} and header chips.
 * Priority: greetingPlaceName → city → timezone city → New York.
 * Never returns "Your City".
 */
export function greetingCityName(loc?: Partial<LocalLocation> | null): string {
  const candidates = [
    loc?.greetingPlaceName,
    loc?.city,
    cityFromTimezone(loc?.tz_id),
    DEFAULT_LOCAL_LOCATION.city
  ];
  for (const candidate of candidates) {
    const value = String(candidate || "").trim();
    if (value && !isPlaceholderCity(value)) return value;
  }
  return DEFAULT_LOCAL_LOCATION.city;
}

function normalizeLocation(raw: Partial<LocalLocation>): LocalLocation {
  const tz = String(raw.tz_id || browserTimeZone()).trim() || browserTimeZone();
  const fallback = fallbackFromTimezone(tz);
  const cityRaw = String(raw.city || "").trim();
  const city = cityRaw && !isPlaceholderCity(cityRaw) ? cityRaw : fallback.city;
  const greetRaw = String(raw.greetingPlaceName || "").trim();
  const greetingPlaceName =
    greetRaw && !isPlaceholderCity(greetRaw) ? greetRaw : city;
  return {
    city,
    greetingPlaceName,
    country: String(raw.country || fallback.country || "").trim(),
    stateOrRegion: String(raw.stateOrRegion || "").trim() || undefined,
    tz_id: tz,
    lat: Number.isFinite(Number(raw.lat)) ? Number(raw.lat) : fallback.lat,
    lon: Number.isFinite(Number(raw.lon)) ? Number(raw.lon) : fallback.lon,
    curatedCityId:
      raw.curatedCityId == null || raw.curatedCityId === ""
        ? null
        : String(raw.curatedCityId),
    helloOverride:
      raw.helloOverride == null || raw.helloOverride === ""
        ? null
        : String(raw.helloOverride),
    source: raw.source === "manual" || raw.source === "geolocation" ? raw.source : undefined,
    pinned: Boolean(raw.pinned),
    updatedAt: Number(raw.updatedAt || 0) || undefined
  };
}

/** Prefer live header city label when it already resolved a real place. */
export function readHeaderCityLabel(): string | null {
  if (typeof document === "undefined") return null;
  try {
    const el = document.getElementById("geo-location-label");
    const text = String(el?.textContent || "").trim();
    if (text && !isPlaceholderCity(text)) return text;
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Best available location for greetings / briefing.
 * 1) Header live label (same as dashboard)
 * 2) Last known / manual persisted location
 * 3) Timezone / New York fallback
 */
export function resolveDisplayLocation(): LocalLocation {
  const stored = readLocalLocation();
  const headerCity = readHeaderCityLabel();
  if (headerCity) {
    return {
      ...stored,
      greetingPlaceName: headerCity,
      city: isPlaceholderCity(stored.city) ? headerCity : stored.city
    };
  }
  return stored;
}

export function readLocalLocation(): LocalLocation {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_LOCATION_KEY) || "");
    if (
      raw &&
      Number.isFinite(Number(raw.lat)) &&
      Number.isFinite(Number(raw.lon)) &&
      String(raw.city || "").trim()
    ) {
      return normalizeLocation(raw as Partial<LocalLocation>);
    }
  } catch {
    /* fall through */
  }

  // Soft migrate from older weather last-loc
  try {
    const legacy = JSON.parse(localStorage.getItem("dimad_weather_last_loc") || "");
    if (legacy && Number.isFinite(Number(legacy.lat)) && Number.isFinite(Number(legacy.lon))) {
      return normalizeLocation({
        city: String(legacy.city || "").trim(),
        country: String(legacy.country || "").trim(),
        tz_id: String(legacy.tz_id || browserTimeZone()).trim() || browserTimeZone(),
        lat: Number(legacy.lat),
        lon: Number(legacy.lon),
        pinned: false
      });
    }
  } catch {
    /* ignore */
  }

  return fallbackFromTimezone(browserTimeZone());
}

export function writeLocalLocation(loc: LocalLocation): LocalLocation {
  const next = normalizeLocation({
    ...loc,
    updatedAt: Date.now()
  });
  try {
    localStorage.setItem(LOCAL_LOCATION_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  // Keep legacy weather loc in sync for CC_YOUR_CITY
  try {
    localStorage.setItem(
      "dimad_weather_last_loc",
      JSON.stringify({
        lat: next.lat,
        lon: next.lon,
        city: next.city,
        country: next.country,
        tz_id: next.tz_id,
        at: next.updatedAt
      })
    );
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new CustomEvent("dimad:local-location", { detail: next }));
  } catch {
    /* ignore */
  }
  return next;
}

export function offsetLabelForTz(tz: string, now = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName");
    return part ? part.value.replace("GMT", "UTC") : "";
  } catch {
    return "";
  }
}
