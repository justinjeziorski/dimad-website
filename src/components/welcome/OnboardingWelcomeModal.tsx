"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { DimadLogo } from "@/components/brand/DimadLogo";
import { AnimatedPoints } from "@/components/welcome/AnimatedPoints";
import { CURATED_CITIES, resolveGeolocationState, resolveManualCity } from "@/data/cities";
import { fetchWeatherByCoords } from "@/lib/city/weather";
import {
  greetingCityName,
  isPlaceholderCity,
  readLocalLocation,
  writeLocalLocation,
  writeLocationServicesEnabled,
  type LocalLocation
} from "@/lib/city/localLocation";
import { writeLastLoginPoints } from "@/lib/welcome/pointsSnapshot";

export type OnboardingWelcomeModalProps = {
  phase: "loading" | "briefing" | "leaving";
  loadingStatus?: string;
  onComplete: (opts: { clockIn: boolean }) => void;
};

type Step = "city" | "points" | "clock";

function authHeaders(): Promise<HeadersInit> {
  return new Promise((resolve) => {
    const auth = (window as Window & { DIMAD_FIREBASE?: { auth?: { currentUser?: { getIdToken: (force?: boolean) => Promise<string> } } } })
      .DIMAD_FIREBASE?.auth;
    const user = auth?.currentUser;
    if (!user) {
      resolve({});
      return;
    }
    user
      .getIdToken(true)
      .then((token) => resolve({ Authorization: `Bearer ${token}` }))
      .catch(() => resolve({}));
  });
}

function resolvedToLocal(
  resolved: ReturnType<typeof resolveManualCity>,
  pinned: boolean
): LocalLocation {
  return writeLocalLocation({
    city: resolved.programmedCity,
    greetingPlaceName: resolved.greetingPlaceName,
    country: resolved.country,
    stateOrRegion: resolved.stateOrRegion,
    tz_id: resolved.timezone,
    lat: resolved.lat,
    lon: resolved.lon,
    curatedCityId: resolved.curatedCityId,
    helloOverride: resolved.helloOverride,
    source: resolved.source,
    pinned
  });
}

export default function OnboardingWelcomeModal({
  phase,
  loadingStatus = "Preparing your workspace…",
  onComplete
}: OnboardingWelcomeModalProps) {
  const [step, setStep] = useState<Step>("city");
  const [loc, setLoc] = useState<LocalLocation>(() => readLocalLocation());
  const [cityId, setCityId] = useState(() => readLocalLocation().curatedCityId || "");
  const [geoBusy, setGeoBusy] = useState(false);
  const [geoMessage, setGeoMessage] = useState("");
  const [pointsFrom, setPointsFrom] = useState(0);
  const [pointsTo, setPointsTo] = useState(0);
  const [pointsReady, setPointsReady] = useState(false);
  const [thankYouOpen, setThankYouOpen] = useState(false);
  const [bonusError, setBonusError] = useState("");
  const [bonusBusy, setBonusBusy] = useState(false);

  const cityOptions = useMemo(
    () =>
      [...CURATED_CITIES].sort((a, b) =>
        `${a.city}, ${a.country}`.localeCompare(`${b.city}, ${b.country}`)
      ),
    []
  );

  const placeLabel = greetingCityName(loc);

  const refreshLocation = useCallback(async () => {
    if (!navigator.geolocation) {
      setGeoMessage("This browser does not support location. Choose a city manually.");
      return;
    }
    setGeoBusy(true);
    setGeoMessage("Requesting location permission…");
    writeLocationServicesEnabled(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 0
        });
      });
      setGeoMessage("Locating your city…");
      const { latitude, longitude } = position.coords;
      const api = await fetchWeatherByCoords(latitude, longitude, "C");
      const resolved = resolveGeolocationState({
        detectedCity: api.location?.name,
        detectedCountry: api.location?.country,
        detectedTimezone: api.location?.tz_id,
        lat: latitude,
        lon: longitude
      });
      const next = resolvedToLocal(resolved, false);
      setLoc(next);
      setCityId(next.curatedCityId || "");
      setGeoMessage(`Location set to ${next.greetingPlaceName || next.city}.`);
      try {
        window.dispatchEvent(new CustomEvent("dimad:location-updated", { detail: next }));
      } catch {
        /* ignore */
      }
    } catch {
      setGeoMessage(
        "We could not read your location. Enable location for this site in your browser settings, or pick a city manually."
      );
    } finally {
      setGeoBusy(false);
    }
  }, []);

  const saveManualCity = useCallback((id: string) => {
    setCityId(id);
    if (!id) return;
    const next = resolvedToLocal(resolveManualCity(id), true);
    setLoc(next);
    setGeoMessage(`City set to ${next.city}.`);
    try {
      window.dispatchEvent(new CustomEvent("dimad:location-updated", { detail: next }));
    } catch {
      /* ignore */
    }
  }, []);

  const claimBonus = useCallback(async () => {
    if (bonusBusy || pointsReady) {
      setStep("points");
      return;
    }
    setBonusBusy(true);
    setBonusError("");
    try {
      const headers = await authHeaders();
      const res = await fetch("/api/membership/welcome-bonus", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers }
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        balanceBefore?: number;
        balanceAfter?: number;
        granted?: number;
        error?: { message?: string };
        message?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error?.message || data.message || "Could not add welcome DIM.");
      }
      const from = Number(data.balanceBefore) || 0;
      const to = Number(data.balanceAfter) || from + (Number(data.granted) || 1000);
      setPointsFrom(from);
      setPointsTo(to);
      writeLastLoginPoints(from);
      try {
        localStorage.setItem("dimad_points_balance", String(to));
        window.dispatchEvent(
          new CustomEvent("dimad:points-changed", { detail: { balance: to, delta: to - from } })
        );
      } catch {
        /* ignore */
      }
      setPointsReady(true);
      setStep("points");
      setThankYouOpen(true);
    } catch (err) {
      setBonusError(err instanceof Error ? err.message : "Could not add welcome DIM.");
    } finally {
      setBonusBusy(false);
    }
  }, [bonusBusy, pointsReady]);

  useEffect(() => {
    if (phase !== "briefing") return;
    // Soft-prompt location once when the tour opens.
    void refreshLocation();
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === "leaving") return null;

  return (
    <div
      className={`ow-overlay${phase === "briefing" ? " is-briefing" : " is-loading"}`}
      aria-live="polite"
      aria-busy={phase === "loading"}
    >
      <style>{ONBOARDING_CSS}</style>

      {phase === "loading" ? (
        <div className="ow-loading">
          <div className="ow-logo">
            <DimadLogo />
          </div>
          <p className="ow-status">{loadingStatus}</p>
        </div>
      ) : (
        <div className="ow-shell">
          <div className="ow-card" role="dialog" aria-labelledby="ow-title">
            <p className="ow-kicker">Member onboarding</p>
            <h2 id="ow-title" className="ow-title">
              Welcome to <span className="dimad-brand">dimad</span>
            </h2>
            <p className="ow-lead">
              Before you enter the workspace, set your city and learn how DIM and Clock In power your
              time log.
            </p>

            <ol className="ow-steps" aria-label="Onboarding steps">
              <li className={step === "city" ? "is-current" : "is-done"}>
                1 · City
              </li>
              <li className={step === "points" ? "is-current" : step === "clock" ? "is-done" : undefined}>
                2 · DIM
              </li>
              <li className={step === "clock" ? "is-current" : undefined}>3 · Clock In</li>
            </ol>

            {step === "city" ? (
              <section className="ow-panel" aria-label="Set your city">
                <h3>Where are you working from?</h3>
                <p className="ow-copy">
                  Geolocation powers your local greeting, weather, and city tools. Features work better when
                  location is enabled for this site in your browser settings.
                </p>
                <div className="ow-city-row">
                  <label className="ow-field">
                    <span>Manually add your city</span>
                    <select
                      value={cityId}
                      onChange={(e) => saveManualCity(e.target.value)}
                    >
                      <option value="">Select a city</option>
                      {cityOptions.map((city) => (
                        <option key={city.id} value={city.id}>
                          {city.city}
                          {city.stateOrRegion ? `, ${city.stateOrRegion}` : ""} · {city.country}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="ow-secondary"
                    disabled={geoBusy}
                    onClick={() => void refreshLocation()}
                  >
                    {geoBusy ? "Refreshing…" : "Refresh location"}
                  </button>
                </div>
                <p className="ow-city-live">
                  Current city: <strong>{placeLabel}</strong>
                  {loc.country ? ` · ${loc.country}` : ""}
                </p>
                {geoMessage ? <p className="ow-note">{geoMessage}</p> : null}
                <button
                  type="button"
                  className="ow-primary"
                  disabled={!placeLabel || isPlaceholderCity(placeLabel)}
                  onClick={() => void claimBonus()}
                >
                  {bonusBusy ? "Adding welcome DIM…" : "Continue"}
                </button>
                {bonusError ? <p className="ow-error">{bonusError}</p> : null}
              </section>
            ) : null}

            {step === "points" ? (
              <section className="ow-panel" aria-label="Welcome DIM">
                <h3>Your membership starts with DIM</h3>
                <p className="ow-copy">
                  New members receive 1,000 DIM to begin earning and redeeming inside the workspace.
                </p>
                <div className="ow-points">
                  <AnimatedPoints
                    key={`welcome-dim-${pointsFrom}-${pointsTo}`}
                    value={pointsTo}
                    from={pointsFrom}
                    delayMs={200}
                    durationMs={1800}
                    suffix=" DIM"
                  />
                </div>
                <div className="ow-how">
                  <p className="ow-how-title">How DIM works</p>
                  <ul className="ow-how-list">
                    <li>DIM is your platform currency for rewards, upgrades, and redemptions.</li>
                    <li>You earn more by clocking in, logging time, and hitting milestones.</li>
                    <li>Your balance lives in DIM Wallet inside Settings — spend it when you are ready.</li>
                  </ul>
                </div>
                <button
                  type="button"
                  className="ow-primary"
                  onClick={() => {
                    setThankYouOpen(false);
                    setStep("clock");
                  }}
                >
                  Continue to Clock In
                </button>
              </section>
            ) : null}

            {step === "clock" ? (
              <section className="ow-panel ow-clock-panel" aria-label="Clock In tour">
                <h3>Earn more by clocking in</h3>
                <p className="ow-copy">
                  Clock In starts your time log. Stay clocked in while you work to log time, hit
                  milestones, and earn DIM automatically.
                </p>
                <div className="ow-coach">
                  <div className="ow-arrow" aria-hidden="true">
                    <span className="ow-arrow-line" />
                    <span className="ow-arrow-head" />
                  </div>
                  <div className="ow-coach-copy">
                    <strong>Clock In</strong>
                    <span>
                      We recommend staying clocked in any time you are using the platform to maximize
                      your point totals.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="ow-primary ow-clock-target"
                    onClick={() => onComplete({ clockIn: true })}
                  >
                    Clock In &amp; enter
                  </button>
                </div>
                <button
                  type="button"
                  className="ow-text"
                  onClick={() => onComplete({ clockIn: false })}
                >
                  Enter dashboard without clocking in
                </button>
              </section>
            ) : null}
          </div>
        </div>
      )}

      {thankYouOpen ? (
        <div className="ow-alert-backdrop" role="presentation">
          <div className="ow-alert" role="alertdialog" aria-labelledby="ow-thanks-title">
            <p id="ow-thanks-title" className="ow-alert-title">
              Thank You For Being a Member
            </p>
            <p className="ow-alert-body">
              1,000 DIM has been added to your wallet. Close this to keep reading how DIM works,
              then continue when you are ready.
            </p>
            <button
              type="button"
              className="ow-primary"
              onClick={() => setThankYouOpen(false)}
            >
              Got it
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const ONBOARDING_CSS = `
  .ow-overlay {
    position: fixed;
    inset: 0;
    z-index: 5000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.25rem;
    font-family: Inter, ui-sans-serif, system-ui, sans-serif;
    color: #f1f5f9;
    background:
      radial-gradient(ellipse 50% 38% at 50% 0%, rgba(245, 185, 66, 0.10), transparent 58%),
      radial-gradient(ellipse 40% 30% at 80% 20%, rgba(56, 189, 248, 0.06), transparent 55%),
      rgba(6, 9, 17, 0.94);
    backdrop-filter: blur(12px);
  }
  .ow-loading { text-align: center; display: grid; gap: 1rem; justify-items: center; }
  .ow-logo { width: min(26rem, 88vw); filter: drop-shadow(0 0 16px rgba(236, 176, 52, 0.2)); }
  .ow-status { color: #94a3b8; font-size: 0.875rem; }
  .ow-shell { width: min(540px, 100%); position: relative; z-index: 1; }
  .ow-card {
    background: rgba(12, 18, 32, 0.92);
    border: 1px solid rgba(255,255,255,0.06);
    border-radius: 1rem;
    padding: 1.35rem 1.35rem 1.45rem;
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
  }
  .ow-kicker {
    margin: 0;
    color: #f5b942;
    font-size: 0.65rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    font-weight: 700;
    font-family: "JetBrains Mono", ui-monospace, monospace;
  }
  .ow-title {
    margin: 0.45rem 0 0.35rem;
    font-size: 1.45rem;
    letter-spacing: -0.02em;
    font-weight: 700;
    color: #f1f5f9;
  }
  .ow-lead, .ow-copy, .ow-note, .ow-city-live {
    color: #94a3b8;
    line-height: 1.55;
    font-size: 0.875rem;
    margin: 0;
  }
  .ow-steps {
    list-style: none;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
    padding: 0;
    margin: 1rem 0 1.15rem;
  }
  .ow-steps li {
    text-align: center;
    font-size: 0.65rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #64748b;
    border: 1px solid rgba(255,255,255,0.06);
    border-radius: 999px;
    padding: 0.45rem 0.25rem;
    background: rgba(8, 12, 22, 0.7);
  }
  .ow-steps li.is-current {
    color: #f5b942;
    border-color: rgba(245,185,66,0.42);
    background: rgba(245,185,66,0.14);
  }
  .ow-steps li.is-done { color: #cbd5e1; border-color: rgba(255,255,255,0.1); }
  .ow-panel h3 {
    margin: 0 0 0.4rem;
    font-size: 1rem;
    font-weight: 700;
    color: #f1f5f9;
  }
  .ow-city-row { display: grid; gap: 0.75rem; margin: 1rem 0; }
  @media (min-width: 640px) {
    .ow-city-row { grid-template-columns: 1fr auto; align-items: end; }
  }
  .ow-field {
    display: grid;
    gap: 0.35rem;
    font-size: 0.65rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #64748b;
    font-weight: 700;
  }
  .ow-field select, .ow-field input {
    width: 100%;
    border-radius: 0.75rem;
    border: 1px solid rgba(255,255,255,0.08);
    background: #080c16;
    color: #f1f5f9;
    padding: 0.75rem 0.85rem;
    font-size: 0.875rem;
    text-transform: none;
    letter-spacing: normal;
    font-weight: 500;
  }
  .ow-field select:focus, .ow-field input:focus {
    outline: none;
    border-color: rgba(245,185,66,0.45);
  }
  .ow-primary, .ow-secondary, .ow-text {
    border: 0;
    cursor: pointer;
    font-family: inherit;
  }
  .ow-primary {
    width: 100%;
    margin-top: 0.9rem;
    border-radius: 999px;
    background: #f5b942;
    color: #060911;
    padding: 0.8rem 1rem;
    font-size: 0.8rem;
    font-weight: 700;
    transition: background 0.15s ease;
  }
  .ow-primary:hover { background: #fbbf24; }
  .ow-primary:disabled { opacity: 0.55; cursor: not-allowed; }
  .ow-secondary {
    border-radius: 999px;
    background: transparent;
    color: #e2e8f0;
    border: 1px solid rgba(255,255,255,0.08);
    padding: 0.75rem 1rem;
    white-space: nowrap;
    font-size: 0.75rem;
    font-weight: 600;
  }
  .ow-secondary:hover { background: rgba(255,255,255,0.04); border-color: rgba(245,185,66,0.35); color: #f5b942; }
  .ow-secondary:disabled { opacity: 0.6; }
  .ow-text {
    display: block;
    width: 100%;
    margin-top: 0.7rem;
    background: transparent;
    color: #64748b;
    padding: 0.45rem;
    font-size: 0.75rem;
    font-weight: 600;
  }
  .ow-text:hover { color: #94a3b8; }
  .ow-error { color: #fb7185; font-size: 0.8rem; margin: 0.6rem 0 0; }
  .ow-points {
    margin: 1.1rem 0 0.85rem;
    font-size: 1.85rem;
    font-weight: 800;
    font-family: "JetBrains Mono", ui-monospace, monospace;
    color: #f5b942;
    text-align: center;
  }
  .ow-how {
    margin-top: 0.35rem;
    padding: 0.85rem 0.95rem;
    border-radius: 0.85rem;
    border: 1px solid rgba(255,255,255,0.06);
    background: rgba(8, 12, 22, 0.85);
  }
  .ow-how-title {
    margin: 0 0 0.45rem;
    font-size: 0.65rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    font-weight: 700;
    color: #f5b942;
  }
  .ow-how-list {
    margin: 0;
    padding-left: 1.05rem;
    color: #94a3b8;
    font-size: 0.82rem;
    line-height: 1.55;
    display: grid;
    gap: 0.35rem;
  }
  .ow-coach {
    position: relative;
    margin-top: 1.05rem;
    padding: 1rem;
    border-radius: 0.85rem;
    border: 1px solid rgba(245,185,66,0.42);
    background: rgba(245,185,66,0.1);
  }
  .ow-coach-copy {
    display: grid;
    gap: 0.3rem;
    margin-bottom: 0.85rem;
    color: #94a3b8;
    font-size: 0.85rem;
    line-height: 1.5;
  }
  .ow-coach-copy strong { color: #f5b942; font-size: 0.8rem; letter-spacing: 0.04em; text-transform: uppercase; }
  .ow-arrow {
    position: absolute;
    right: 1.35rem;
    top: -1.45rem;
    width: 2rem;
    height: 2.25rem;
    display: grid;
    justify-items: center;
    animation: ow-bounce 1.2s ease-in-out infinite;
  }
  .ow-arrow-line {
    width: 2px;
    height: 1.25rem;
    background: #f5b942;
  }
  .ow-arrow-head {
    width: 0;
    height: 0;
    border-left: 6px solid transparent;
    border-right: 6px solid transparent;
    border-top: 8px solid #f5b942;
  }
  .ow-clock-target { margin-top: 0; }
  .ow-alert-backdrop {
    position: fixed;
    inset: 0;
    z-index: 5100;
    display: grid;
    place-items: center;
    background: rgba(6, 9, 17, 0.78);
    padding: 1rem;
  }
  .ow-alert {
    width: min(380px, 100%);
    border-radius: 1rem;
    background: rgba(12, 18, 32, 0.98);
    border: 1px solid rgba(245,185,66,0.42);
    padding: 1.25rem;
    text-align: center;
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
  }
  .ow-alert-title { margin: 0; color: #f5b942; font-size: 1.05rem; font-weight: 800; }
  .ow-alert-body { color: #94a3b8; margin: 0.55rem 0 0.95rem; font-size: 0.875rem; line-height: 1.5; }
  @keyframes ow-bounce {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(6px); }
  }
`;
