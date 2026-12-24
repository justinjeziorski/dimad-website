"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DimadLogo } from "@/components/brand/DimadLogo";
import {
  AnimatedPoints,
  FloatingDeltaPill
} from "@/components/welcome/AnimatedPoints";
import LiveClock from "@/components/dashboard/LiveClock";
import { getLocalGreeting } from "@/lib/city/localGreeting";
import {
  DEFAULT_LOCAL_LOCATION,
  greetingCityName,
  isPlaceholderCity,
  readHeaderCityLabel,
  resolveDisplayLocation,
  type LocalLocation
} from "@/lib/city/localLocation";
import {
  hasLastLoginPointsSnapshot,
  readCurrentPoints,
  readLastLoginPoints,
  readStreakDays,
  seedDemoPointsDelta,
  writeLastLoginPoints
} from "@/lib/welcome/pointsSnapshot";
import {
  formatFocusHms,
  isFocusTimerRunning,
  readTodayFocusSeconds,
  readWeeklyTimesheet,
  type WeekDayRow
} from "@/lib/welcome/focusTimesheet";
import { EMERGENCY_FALLBACK_QUOTE } from "@/lib/quotes/fallback";

export type WelcomePhase = "loading" | "briefing" | "leaving";

export type DailyWelcomeModalProps = {
  phase: WelcomePhase;
  loadingStatus?: string;
  syncStatus?: string;
  syncTone?: "syncing" | "ready" | "partial";
  progress?: number | null;
  /** @deprecated Prefer live timer state from focusTimesheet. */
  needsClockIn?: boolean;
  onClockIn: () => void;
  onDismiss: () => void;
  /** Manual reopen — skip entrance delay quirks. */
  forceOpen?: boolean;
};

type GoalRow = {
  id: string;
  text: string;
  done: boolean;
  horizon: string;
};

type AgendaRow = {
  id: string;
  title: string;
  timeLabel: string;
  startSort: string;
};

type QuoteView = {
  quote: string;
  author: string;
  context?: string;
};

type DimadGoalsApi = {
  itemsFor: (horizon: string, date: Date) => Array<{
    id: string;
    text: string;
    done?: boolean;
    recurring?: boolean;
  }>;
  isDone: (goal: { id: string; done?: boolean; donePeriods?: Record<string, boolean> }, key: string) => boolean;
  periodStart: (horizon: string, date: Date) => string;
  setDone: (horizon: string, id: string, done: boolean, periodKey?: string) => void;
  spawnGoal: (horizon: string, fields: Record<string, unknown>) => void;
  persist: (state?: unknown) => void;
  state: () => { goals: Record<string, unknown[]> };
  openComposer: () => void;
  showComposer?: (edit: boolean) => void;
  _composerHorizon?: string;
  _composerDate?: Date;
  render?: () => void;
  escape?: (s: string) => string;
};

type DimadCalApi = {
  load?: () => Array<{
    id?: string;
    title?: string;
    date?: string;
    startTime?: string;
    time?: string;
    allDay?: boolean;
    cancelled?: boolean;
  }>;
};

type DailyQuoteApi = {
  pick?: () => { q?: string; quote?: string; a?: string; author?: string; context?: string } | null;
  html?: () => string;
  fetchToday?: () => Promise<unknown>;
};

function goalsApi(): DimadGoalsApi | undefined {
  return (window as Window & { DIMAD_GOALS?: DimadGoalsApi }).DIMAD_GOALS;
}

function calApi(): DimadCalApi | undefined {
  return (window as Window & { DIMAD_CAL?: DimadCalApi }).DIMAD_CAL;
}

function quoteApi(): DailyQuoteApi | undefined {
  return (window as Window & { DAILY_QUOTE?: DailyQuoteApi }).DAILY_QUOTE;
}

function formatTodayLong(d = new Date()): string {
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric"
  });
}

function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function readQuote(): QuoteView {
  try {
    const picked = quoteApi()?.pick?.();
    if (picked) {
      return {
        quote: String(picked.quote || picked.q || "").trim() || EMERGENCY_FALLBACK_QUOTE.quote,
        author: String(picked.author || picked.a || EMERGENCY_FALLBACK_QUOTE.author).trim() || EMERGENCY_FALLBACK_QUOTE.author,
        context: picked.context ? String(picked.context) : EMERGENCY_FALLBACK_QUOTE.context
      };
    }
  } catch {
    /* ignore */
  }
  return {
    quote: EMERGENCY_FALLBACK_QUOTE.quote,
    author: EMERGENCY_FALLBACK_QUOTE.author,
    context: EMERGENCY_FALLBACK_QUOTE.context
  };
}

function readTodayGoals(): GoalRow[] {
  const g = goalsApi();
  if (!g?.itemsFor || !g.periodStart || !g.isDone) return [];
  const now = new Date();
  const key = g.periodStart("daily", now);
  return g.itemsFor("daily", now).map((item) => ({
    id: item.id,
    text: item.text || "Untitled target",
    done: g.isDone(item, key),
    horizon: "daily"
  }));
}

function readTodayAgenda(): AgendaRow[] {
  const load = calApi()?.load;
  if (typeof load !== "function") return [];
  const key = todayKey();
  const rows = (load() || [])
    .filter((ev) => ev && !ev.cancelled && String(ev.date || "") === key)
    .map((ev) => {
      const start = String(ev.startTime || ev.time || "").trim();
      return {
        id: String(ev.id || `${ev.title}-${start}`),
        title: String(ev.title || "Untitled event"),
        timeLabel: ev.allDay ? "All day" : start || "—",
        startSort: ev.allDay ? "00:00" : start || "99:99"
      };
    })
    .sort((a, b) => a.startSort.localeCompare(b.startSort));
  return rows;
}

function ensurePlayfairCss() {
  if (typeof document === "undefined") return;
  if (document.getElementById("dimad-playfair-css")) return;
  const style = document.createElement("style");
  style.id = "dimad-playfair-css";
  style.textContent = `
    @import url("https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;0,700;1,600;1,700&display=swap");
    .font-playfair-embed { font-family: "Playfair Display", Georgia, serif; }
  `;
  document.head.appendChild(style);
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let done = false;
    const timer = window.setTimeout(() => {
      if (done) return;
      done = true;
      resolve(fallback);
    }, ms);
    promise
      .then((value) => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        resolve(fallback);
      });
  });
}

async function syncWalletBalance(): Promise<void> {
  try {
    const eng = (
      window as Window & {
        DIM_ENGINE?: { syncFromServer?: () => Promise<boolean> };
      }
    ).DIM_ENGINE;
    if (typeof eng?.syncFromServer === "function") {
      await withTimeout(eng.syncFromServer(), 4000, false);
      return;
    }
  } catch {
    /* fall through */
  }
  try {
    const auth = (
      window as Window & {
        DIMAD_FIREBASE?: { auth?: { currentUser?: { getIdToken: (force?: boolean) => Promise<string> } } };
      }
    ).DIMAD_FIREBASE?.auth;
    const user = auth?.currentUser;
    if (!user) return;
    const token = await withTimeout(user.getIdToken(true), 4000, "");
    if (!token) return;
    const res = await withTimeout(
      fetch("/api/dim/wallet", {
        headers: { Authorization: `Bearer ${token}` }
      }),
      4000,
      null as Response | null
    );
    if (!res || !res.ok) return;
    const data = (await res.json().catch(() => ({}))) as {
      wallet?: { balance?: number };
    };
    const balance = Number(data.wallet?.balance);
    if (!Number.isFinite(balance)) return;
    try {
      localStorage.setItem("dimad_last_login_points", String(balance));
      localStorage.setItem("dimad_points_balance", String(balance));
    } catch {
      /* ignore */
    }
    const eng = (window as Window & { DIM_ENGINE?: { user?: { totalDimBalance?: number }; updateUI?: () => void } })
      .DIM_ENGINE;
    if (eng?.user) {
      eng.user.totalDimBalance = balance;
      eng.updateUI?.();
    }
  } catch {
    /* keep whatever balance we already have */
  }
}

async function hydrateQuote(): Promise<QuoteView> {
  try {
    const dq = quoteApi();
    if (dq?.fetchToday) {
      await withTimeout(dq.fetchToday(), 3500, null);
      return readQuote();
    }
    const res = await withTimeout(
      fetch("/api/quotes/daily", { credentials: "include", cache: "no-store" }),
      3500,
      null as Response | null
    );
    if (res?.ok) {
      const data = await res.json();
      if (data?.quote) {
        return {
          quote: String(data.quote),
          author: String(data.author || EMERGENCY_FALLBACK_QUOTE.author),
          context: data.context ? String(data.context) : undefined
        };
      }
    }
  } catch {
    /* fall through */
  }
  return readQuote();
}

function withHeaderCity(loc: LocalLocation): LocalLocation {
  const headerCity = readHeaderCityLabel();
  if (!headerCity) return loc;
  return {
    ...loc,
    greetingPlaceName: headerCity,
    city: isPlaceholderCity(loc.city) ? headerCity : loc.city
  };
}

/**
 * Match the dashboard header: prefer live geo label, then last known / manual home,
 * then timezone fallback. Never resolves to "Your City".
 */
function waitForSettledLocation(ms = 1800): Promise<LocalLocation> {
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;
    let poll = 0;
    const finish = (loc: LocalLocation) => {
      if (settled) return;
      settled = true;
      if (timer) window.clearTimeout(timer);
      if (poll) window.clearInterval(poll);
      window.removeEventListener("dimad:local-location", onEvent as EventListener);
      window.removeEventListener("dimad:location-updated", onEvent as EventListener);
      resolve(withHeaderCity(loc));
    };
    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent<LocalLocation>).detail;
      const next = detail && detail.city ? detail : resolveDisplayLocation();
      if (!isPlaceholderCity(greetingCityName(next))) {
        finish(next);
      }
    };
    window.addEventListener("dimad:local-location", onEvent as EventListener);
    window.addEventListener("dimad:location-updated", onEvent as EventListener);
    try {
      const current = resolveDisplayLocation();
      const place = greetingCityName(current);
      if (
        !isPlaceholderCity(place) &&
        (current.pinned ||
          current.source === "manual" ||
          current.source === "geolocation" ||
          Boolean(readHeaderCityLabel()))
      ) {
        finish(current);
        return;
      }
    } catch {
      /* wait for timeout / poll */
    }
    poll = window.setInterval(() => {
      try {
        const headerCity = readHeaderCityLabel();
        if (headerCity) {
          finish(resolveDisplayLocation());
          return;
        }
        const current = resolveDisplayLocation();
        if (
          !isPlaceholderCity(greetingCityName(current)) &&
          (current.source === "geolocation" || current.pinned || current.source === "manual")
        ) {
          finish(current);
        }
      } catch {
        /* keep waiting */
      }
    }, 120);
    timer = window.setTimeout(() => {
      try {
        finish(resolveDisplayLocation());
      } catch {
        finish(DEFAULT_LOCAL_LOCATION);
      }
    }, ms);
  });
}

export function DailyWelcomeModal({
  phase,
  loadingStatus = "Establishing secure gateway session…",
  syncStatus,
  syncTone = "syncing",
  progress = null,
  needsClockIn = true,
  onClockIn,
  onDismiss
}: DailyWelcomeModalProps) {
  const [contentReady, setContentReady] = useState(false);
  const [loc, setLoc] = useState<LocalLocation>(() => DEFAULT_LOCAL_LOCATION);

  const greeting = useMemo(() => {
    const place = greetingCityName(loc);
    if (loc.helloOverride) {
      return { word: loc.helloOverride, city: place };
    }
    return getLocalGreeting(place, loc.country);
  }, [loc]);

  const [quote, setQuote] = useState<QuoteView>({ quote: "", author: "" });
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [agenda, setAgenda] = useState<AgendaRow[]>([]);
  const [goalDraft, setGoalDraft] = useState("");
  const [recurringPrompt, setRecurringPrompt] = useState<string | null>(null);
  const [clockHelpOpen, setClockHelpOpen] = useState(false);

  const [currentPoints, setCurrentPoints] = useState(0);
  const [rollFrom, setRollFrom] = useState(0);
  const [pointsDelta, setPointsDelta] = useState(0);
  const [deltaPulseKey, setDeltaPulseKey] = useState(0);
  const [rollToken, setRollToken] = useState(0);
  const [weekRows, setWeekRows] = useState<WeekDayRow[]>([]);
  const [todaySeconds, setTodaySeconds] = useState(0);
  const [clockedIn, setClockedIn] = useState(false);
  const [streak, setStreak] = useState(0);
  const snapshotWritten = useRef(false);

  useEffect(() => {
    ensurePlayfairCss();
  }, []);

  useEffect(() => {
    if (phase !== "briefing") {
      setContentReady(false);
      return;
    }

    let cancelled = false;
    setContentReady(false);

    (async () => {
      const previousSnapshot = hasLastLoginPointsSnapshot()
        ? readLastLoginPoints()
        : null;

      try {
        const [, nextQuote, nextLoc] = await Promise.all([
          syncWalletBalance(),
          hydrateQuote(),
          waitForSettledLocation()
        ]);
        if (cancelled) return;
        setQuote(nextQuote);
        setLoc(nextLoc);
      } catch {
        if (cancelled) return;
        try {
          setQuote(readQuote());
          setLoc(withHeaderCity(resolveDisplayLocation()));
        } catch {
          setQuote(readQuote());
          setLoc(DEFAULT_LOCAL_LOCATION);
        }
      }

      if (cancelled) return;

      try {
        seedDemoPointsDelta(150);
        const cur = readCurrentPoints();
        const prev = previousSnapshot != null ? previousSnapshot : cur;
        setRollFrom(prev);
        setCurrentPoints(cur);
        setPointsDelta(Math.max(0, cur - prev));
        setRollToken((n) => n + 1);
        setDeltaPulseKey((n) => n + 1);
        setGoals(readTodayGoals());
        setAgenda(readTodayAgenda());
        setWeekRows(readWeeklyTimesheet());
        setTodaySeconds(readTodayFocusSeconds());
        setClockedIn(isFocusTimerRunning());
        setStreak(readStreakDays());
        // Keep greeting in sync with whatever the dashboard header is showing.
        setLoc(withHeaderCity(resolveDisplayLocation()));
        snapshotWritten.current = false;
      } finally {
        if (!cancelled) setContentReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== "briefing" || !contentReady) return;
    const tick = () => {
      setWeekRows(readWeeklyTimesheet());
      setTodaySeconds(readTodayFocusSeconds());
      setClockedIn(isFocusTimerRunning());
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase, contentReady]);

  useEffect(() => {
    if (phase !== "briefing" || !contentReady || snapshotWritten.current) return;
    // Persist after the entrance delay + digit roll finishes.
    const t = window.setTimeout(() => {
      writeLastLoginPoints(readCurrentPoints());
      snapshotWritten.current = true;
    }, 2800);
    return () => window.clearTimeout(t);
  }, [phase, contentReady, currentPoints, rollToken]);

  const refreshGoals = useCallback(() => {
    setGoals(readTodayGoals());
    try {
      goalsApi()?.render?.();
    } catch {
      /* ignore */
    }
  }, []);

  const toggleGoal = useCallback(
    (goal: GoalRow) => {
      const g = goalsApi();
      if (!g?.setDone || !g.periodStart) return;
      const key = g.periodStart("daily", new Date());
      const nextDone = !goal.done;
      g.setDone("daily", goal.id, nextDone, key);
      refreshGoals();
    },
    [refreshGoals]
  );

  const saveTodayOnly = useCallback(
    (text: string) => {
      const g = goalsApi();
      if (!g?.spawnGoal || !g.periodStart || !g.persist || !g.state) return;
      const start = g.periodStart("daily", new Date());
      g.spawnGoal("daily", {
        text,
        recurring: false,
        start,
        weekdays: [0, 1, 2, 3, 4, 5, 6]
      });
      g.persist(g.state());
      setGoalDraft("");
      setRecurringPrompt(null);
      refreshGoals();
    },
    [refreshGoals]
  );

  const openRecurringComposer = useCallback((text: string) => {
    const g = goalsApi();
    if (!g?.openComposer) {
      saveTodayOnly(text);
      return;
    }
    g._composerHorizon = "daily";
    g._composerDate = new Date();
    g.openComposer();
    window.setTimeout(() => {
      const modal = document.getElementById("goal-new-modal");
      if (modal) modal.style.zIndex = "5100";
      const textEl = document.getElementById("gn-text") as HTMLTextAreaElement | HTMLInputElement | null;
      const rec = document.getElementById("gn-recurring") as HTMLInputElement | null;
      if (textEl) textEl.value = text;
      if (rec) {
        rec.checked = true;
        rec.dispatchEvent(new Event("change", { bubbles: true }));
      }
      try {
        g.showComposer?.(false);
      } catch {
        /* ignore */
      }
    }, 40);
    setGoalDraft("");
    setRecurringPrompt(null);
    // Keep briefing open; poll goals after composer closes.
    const poll = window.setInterval(() => {
      const modal = document.getElementById("goal-new-modal");
      const open = modal && !modal.classList.contains("hidden");
      if (!open) {
        window.clearInterval(poll);
        refreshGoals();
      }
    }, 400);
    window.setTimeout(() => window.clearInterval(poll), 120000);
  }, [refreshGoals, saveTodayOnly]);

  const barWidth =
    progress != null && Number.isFinite(progress)
      ? `${Math.max(8, Math.min(100, Math.round(progress * 100)))}%`
      : undefined;

  if (phase === "leaving") return null;

  const showBriefing = phase === "briefing" && contentReady;

  return (
    <div
      className={`dw-overlay${showBriefing ? " is-briefing" : " is-loading"}`}
      aria-live="polite"
      aria-busy={!showBriefing}
    >
      <style>{WELCOME_CSS}</style>

      {!showBriefing ? (
        <div className="dw-loading">
          <div className="dw-logo-pulse">
            <DimadLogo variant="full" color="#f5b942" />
          </div>
          <p className="dw-brand-kicker dimad-wordmark" aria-label="dimad OS">
            <span className="dimad-wordmark__name">dimad</span>
            <span className="dimad-wordmark__os">OS</span>
          </p>
          <p className="dw-status" id="welcome-loading-status">
            {phase === "briefing" ? "Preparing your briefing…" : loadingStatus}
          </p>
          <div className="dw-bar" aria-hidden="true">
            <span
              style={
                barWidth
                  ? {
                      width: barWidth,
                      animation: "none",
                      background: "linear-gradient(90deg, #d4af37 0%, #f5b942 50%, #f0d78c 100%)"
                    }
                  : undefined
              }
            />
          </div>
        </div>
      ) : (
        <div className="dw-briefing-shell">
          <div className="dw-card" role="dialog" aria-labelledby="dw-greeting">
            <button
              type="button"
              className="dw-close"
              aria-label="Close without clocking in or out"
              onClick={onDismiss}
            >
              ×
            </button>
            <header className="dw-card-head">
              <div className="dw-head-left">
                <p className="dw-kicker">Daily Briefing</p>
                <div className="dw-greeting-row">
                  <h2 id="dw-greeting" className="dw-greeting font-playfair-embed">
                    {greeting.word}, {greeting.city || "Yerevan"}
                  </h2>
                  <LiveClock
                    tz={loc.tz_id || "Asia/Yerevan"}
                    mode="time"
                    className="dw-live-clock"
                  />
                </div>
                <p className="dw-date">{formatTodayLong()}</p>
              </div>
              <div className="dw-points-block">
                {pointsDelta > 0 ? (
                  <FloatingDeltaPill delta={pointsDelta} pulseKey={deltaPulseKey} />
                ) : (
                  <div className="dw-streak-fallback">
                    <span className="tabular">{currentPoints.toLocaleString()} pts</span>
                    <span className="muted">{streak}d streak</span>
                  </div>
                )}
                <div className="dw-points-total">
                  <AnimatedPoints
                    key={`dim-roll-${rollToken}-${rollFrom}-${currentPoints}`}
                    value={currentPoints}
                    from={rollFrom}
                    delayMs={700}
                    durationMs={1800}
                    suffix=" DIM"
                  />
                </div>
              </div>
            </header>

            <section className="dw-quote" aria-label="Quote of the day">
              <span className="dw-quote-mark font-playfair-embed" aria-hidden>
                “
              </span>
              <blockquote className="font-playfair-embed">“{quote.quote}”</blockquote>
              <div className={`dw-quote-meta${quote.context ? " has-context" : ""}`}>
                <span className="dw-quote-author">— {quote.author}</span>
                {quote.context ? <span className="dw-quote-context">{quote.context}</span> : null}
              </div>
            </section>

            <div className="dw-columns">
              <section className="dw-col" aria-label="Daily goals">
                <div className="dw-col-label">Daily Goals</div>
                {goals.length ? (
                  <ul className="dw-goal-list">
                    {goals.map((goal) => (
                      <li key={goal.id} className={goal.done ? "is-done" : undefined}>
                        <button
                          type="button"
                          className={`dw-check${goal.done ? " on" : ""}`}
                          aria-pressed={goal.done}
                          onClick={() => toggleGoal(goal)}
                          title={goal.done ? "Mark incomplete" : "Mark complete"}
                        />
                        <span>{goal.text}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="dw-empty-set">
                    <p>Set one goal for today</p>
                    <div className="dw-goal-form">
                      <input
                        type="text"
                        value={goalDraft}
                        onChange={(e) => setGoalDraft(e.target.value)}
                        placeholder="What will you achieve today?"
                        maxLength={160}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && goalDraft.trim()) {
                            setRecurringPrompt(goalDraft.trim());
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="dw-save-goal"
                        disabled={!goalDraft.trim()}
                        onClick={() => {
                          if (goalDraft.trim()) setRecurringPrompt(goalDraft.trim());
                        }}
                      >
                        + Save Goal
                      </button>
                    </div>
                  </div>
                )}
              </section>

              <section className="dw-col" aria-label="Today's agenda">
                <div className="dw-col-label">Today&apos;s Agenda</div>
                {agenda.length ? (
                  <ul className="dw-agenda-list">
                    {agenda.map((ev) => (
                      <li key={ev.id}>
                        <time className="tabular">{ev.timeLabel}</time>
                        <span>{ev.title}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="dw-empty">No events are scheduled for today.</p>
                )}
              </section>
            </div>

            <section className="dw-timesheet" aria-label="Weekly timesheet">
              <div className="dw-timesheet-head">
                <div className="dw-col-label">Weekly Timesheet</div>
                <div className={`dw-today-ticker${clockedIn ? " is-live" : ""}`}>
                  <span className="dw-today-label">Today</span>
                  <span className="dw-today-value tabular">{formatFocusHms(todaySeconds)}</span>
                  {clockedIn ? <span className="dw-live-dot" aria-hidden="true" /> : null}
                </div>
              </div>
              <ul className="dw-week-grid">
                {weekRows.map((row) => (
                  <li key={row.key} className={row.isToday ? "is-today" : undefined}>
                    <span className="dw-week-day">{row.short}</span>
                    <span className="dw-week-time tabular">
                      {row.isToday ? formatFocusHms(todaySeconds) : formatFocusHms(row.seconds)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <div className="dw-actions">
              <button
                type="button"
                className={`dw-primary${clockedIn ? " is-out" : ""}`}
                onClick={onClockIn}
              >
                {clockedIn ? "Clock Out" : "Clock In"}
              </button>
              <button
                type="button"
                className="dw-help"
                aria-label="What does Clock In do?"
                aria-expanded={clockHelpOpen}
                onClick={() => setClockHelpOpen((v) => !v)}
              >
                ?
              </button>
            </div>
            {clockHelpOpen ? (
              <p className="dw-help-copy">
                Starts your time log for this work session. We recommend staying clocked in any time
                you are using the platform to maximize your DIM point totals. Use the × to close
                without changing your clock state.
              </p>
            ) : null}
          </div>
        </div>
      )}

      {recurringPrompt ? (
        <div className="dw-recurring-backdrop" role="presentation">
          <div className="dw-recurring-card" role="dialog" aria-labelledby="dw-recurring-title">
            <p id="dw-recurring-title" className="dw-kicker">
              Recurring?
            </p>
            <p className="dw-recurring-q">
              Set &ldquo;{recurringPrompt}&rdquo; as a recurring daily goal?
            </p>
            <div className="dw-recurring-actions">
              <button
                type="button"
                className="dw-ghost"
                onClick={() => saveTodayOnly(recurringPrompt)}
              >
                No — today only
              </button>
              <button
                type="button"
                className="dw-primary"
                onClick={() => openRecurringComposer(recurringPrompt)}
              >
                Yes — configure
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const WELCOME_CSS = `
  .dw-overlay {
    position: fixed;
    inset: 0;
    z-index: 5000;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.25rem;
    font-family: Inter, ui-sans-serif, system-ui, sans-serif;
    color: #f1f5f9;
    transition: background 0.55s ease, backdrop-filter 0.55s ease;
    overflow: hidden;
  }
  .dw-overlay::before {
    content: "";
    position: absolute;
    inset: -20%;
    pointer-events: none;
    z-index: 0;
    background:
      radial-gradient(ellipse 55% 42% at 50% 18%, rgba(245, 185, 66, 0.28), transparent 62%),
      radial-gradient(ellipse 40% 36% at 82% 22%, rgba(251, 191, 36, 0.16), transparent 58%),
      radial-gradient(ellipse 38% 34% at 14% 78%, rgba(212, 175, 55, 0.12), transparent 60%),
      radial-gradient(ellipse 70% 55% at 50% 100%, rgba(245, 185, 66, 0.08), transparent 70%);
    animation: dw-glow-breathe 5.5s ease-in-out infinite;
  }
  .dw-overlay::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 0;
    background:
      radial-gradient(circle at 70% 12%, rgba(245, 185, 66, 0.1), transparent 28%),
      radial-gradient(circle at 30% 88%, rgba(251, 191, 36, 0.07), transparent 32%);
    opacity: 0.9;
  }
  .dw-overlay > * {
    position: relative;
    z-index: 1;
  }
  .dw-overlay.is-loading,
  .dw-overlay.is-briefing {
    background:
      radial-gradient(ellipse at 50% 28%, rgba(245, 185, 66, 0.2), transparent 50%),
      #060911;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }
  .dw-overlay.is-briefing {
    padding: 0.65rem clamp(1.15rem, 4vw, 2.75rem);
  }
  @keyframes dw-glow-breathe {
    0%, 100% { opacity: 0.75; transform: scale(1); }
    50% { opacity: 1; transform: scale(1.04); }
  }
  .dw-loading {
    display: grid;
    gap: 0.55rem;
    justify-items: center;
    text-align: center;
    animation: dw-fade-in 480ms ease both;
  }
  .dw-logo-pulse {
    width: min(11rem, 56vw);
    filter: drop-shadow(0 0 28px rgba(245, 185, 66, 0.28));
    animation: dw-logo-pulse 2.4s ease-in-out infinite;
  }
  @keyframes dw-logo-pulse {
    0%, 100% { transform: scale(1); filter: drop-shadow(0 0 18px rgba(245, 185, 66, 0.18)); }
    50% { transform: scale(1.035); filter: drop-shadow(0 0 34px rgba(245, 185, 66, 0.38)); }
  }
  .dw-kicker {
    margin: 0;
    font-size: 10px;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: #f5b942;
    font-weight: 700;
    font-family: "JetBrains Mono", ui-monospace, monospace;
  }
  .dw-brand-kicker.dimad-wordmark {
    margin: 0;
    font-size: 12px;
    font-family: Inter, ui-sans-serif, system-ui, sans-serif;
    font-weight: 900;
    letter-spacing: 0.08em;
    white-space: nowrap;
    text-transform: none;
    color: inherit;
  }
  .dw-brand-kicker .dimad-wordmark__name { color: #f1f5f9; }
  .dw-brand-kicker .dimad-wordmark__os { color: #f5b942; }
  .dw-status {
    margin: 0.2rem 0 0;
    font-size: 12px;
    color: #94a3b8;
  }
  .dw-bar {
    width: min(14rem, 70vw);
    height: 3px;
    border-radius: 999px;
    background: #141c2b;
    overflow: hidden;
    margin-top: 0.75rem;
    border: 1px solid rgba(245, 185, 66, 0.18);
  }
  .dw-bar > span {
    display: block;
    height: 100%;
    width: 35%;
    border-radius: inherit;
    background: linear-gradient(90deg, #f5b942, #fbbf24, #f5b942);
    background-size: 200% 100%;
    animation: dw-bar-slide 1.2s linear infinite;
  }
  @keyframes dw-bar-slide {
    from { transform: translateX(-120%); }
    to { transform: translateX(320%); }
  }
  .dw-sync {
    margin: 10px 0 0;
    font-size: 10px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #64748b;
    min-height: 1.2em;
  }
  .dw-sync.is-ready { color: #34d399; }
  .dw-sync.is-partial { color: #fbbf24; }
  .dw-briefing-shell {
    width: min(44rem, 100%);
    max-height: 100%;
    min-height: 0;
    overflow: hidden;
    animation: dw-scale-in 420ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .dw-card {
    position: relative;
    width: 100%;
    border: 1px solid rgba(245, 185, 66, 0.42);
    background:
      radial-gradient(ellipse 80% 55% at 100% 0%, rgba(245, 185, 66, 0.1), transparent 55%),
      rgba(12, 18, 32, 0.92);
    backdrop-filter: blur(16px);
    border-radius: 1.15rem;
    padding: 0.75rem 0.95rem 0.8rem;
    box-shadow:
      0 28px 70px rgba(0, 0, 0, 0.5),
      0 0 60px rgba(245, 185, 66, 0.1),
      inset 0 1px 0 rgba(245, 185, 66, 0.12);
  }
  .dw-card-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    padding-right: 1.75rem;
  }
  .dw-greeting-row {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.65rem 0.85rem;
    margin-top: 0.2rem;
  }
  .dw-greeting {
    margin: 0;
    font-size: clamp(1.2rem, 1.2vw + 0.7rem, 1.55rem);
    font-weight: 700;
    color: #fff;
    letter-spacing: -0.01em;
  }
  .dw-live-clock {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: clamp(1.05rem, 1.2vw + 0.7rem, 1.35rem);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: #f5b942;
    letter-spacing: -0.02em;
    line-height: 1;
  }
  .dw-date {
    margin: 0.15rem 0 0;
    font-size: 11px;
    color: #94a3b8;
    font-family: "JetBrains Mono", ui-monospace, monospace;
    letter-spacing: 0.04em;
  }
  .dw-points-block {
    display: grid;
    gap: 0.45rem;
    justify-items: end;
    text-align: right;
    filter: drop-shadow(0 0 18px rgba(245, 185, 66, 0.18));
  }
  .dw-points-total {
    color: #f5b942;
    font-size: 1.05rem;
  }
  .dw-streak-fallback {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.28rem 0.65rem;
    border-radius: 999px;
    border: 1px solid rgba(245, 185, 66, 0.35);
    background: rgba(245, 185, 66, 0.08);
    font-size: 11px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: #f5b942;
  }
  .dw-streak-fallback .muted { color: #94a3b8; font-weight: 600; }
  .dw-quote {
    position: relative;
    margin-top: 0.55rem;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 0.9rem;
    background: rgba(8, 12, 22, 0.75);
    padding: 0.55rem 0.8rem 0.5rem;
    box-shadow: inset 0 1px 0 rgba(255,255,255,0.04);
  }
  .dw-quote-mark {
    position: absolute;
    top: -0.7rem;
    left: 0.85rem;
    font-size: 1.7rem;
    color: rgba(251, 191, 36, 0.8);
    line-height: 1;
    pointer-events: none;
    user-select: none;
  }
  .dw-quote blockquote {
    margin: 0;
    padding-top: 0.2rem;
    font-size: 0.84rem;
    font-style: italic;
    line-height: 1.32;
    color: #f1f5f9;
  }
  .dw-quote-meta {
    margin-top: 0.4rem;
    padding-top: 0.35rem;
    border-top: 1px solid rgba(255,255,255,0.1);
    display: grid;
    gap: 0.35rem;
  }
  .dw-quote-meta.has-context {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
    align-items: start;
  }
  .dw-quote-author {
    font-size: 12px;
    font-weight: 600;
    color: #fbbf24;
    letter-spacing: 0.02em;
  }
  .dw-quote-context {
    font-size: 11px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    color: #94a3b8;
    line-height: 1.35;
    text-align: right;
  }
  .dw-columns {
    margin-top: 0.5rem;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.55rem;
  }
  @media (max-width: 720px) {
    .dw-columns { grid-template-columns: 1fr; }
    .dw-quote-meta.has-context { grid-template-columns: 1fr; }
    .dw-quote-context { text-align: left; }
  }
  .dw-col {
    border: 1px solid rgba(255, 255, 255, 0.06);
    background: #080c16;
    border-radius: 0.85rem;
    padding: 0.5rem 0.65rem;
    min-height: 0;
  }
  .dw-col-label {
    font-size: 9px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: #f5b942;
    font-weight: 700;
    font-family: "JetBrains Mono", ui-monospace, monospace;
    margin-bottom: 0.3rem;
  }
  .dw-goal-list, .dw-agenda-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.4rem;
    max-height: 11rem;
    overflow: auto;
  }
  .dw-goal-list li, .dw-agenda-list li {
    display: flex;
    align-items: flex-start;
    gap: 0.55rem;
    font-size: 12px;
    color: #cbd5e1;
    line-height: 1.4;
  }
  .dw-goal-list li.is-done span {
    color: #64748b;
    text-decoration: line-through;
  }
  .dw-check {
    width: 15px;
    height: 15px;
    margin-top: 1px;
    flex-shrink: 0;
    border-radius: 4px;
    border: 1px solid rgba(245, 185, 66, 0.45);
    background: transparent;
    cursor: pointer;
    padding: 0;
  }
  .dw-check.on {
    background: #34d399;
    border-color: #34d399;
    box-shadow: 0 0 8px rgba(52, 211, 153, 0.35);
  }
  .dw-agenda-list time {
    flex-shrink: 0;
    min-width: 3.4rem;
    font-size: 10px;
    font-weight: 700;
    color: #f5b942;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
  }
  .dw-empty {
    margin: 0;
    font-size: 12px;
    color: #64748b;
    font-style: italic;
  }
  .dw-empty-set p {
    margin: 0 0 0.3rem;
    font-size: 12px;
    color: #94a3b8;
  }
  .dw-goal-form {
    display: grid;
    gap: 0.3rem;
  }
  .dw-goal-form input {
    width: 100%;
    border: 1px solid rgba(255,255,255,0.08);
    background: #060911;
    color: #f1f5f9;
    border-radius: 0.65rem;
    padding: 0.35rem 0.55rem;
    font: inherit;
    font-size: 12px;
  }
  .dw-goal-form input:focus {
    outline: none;
    border-color: rgba(245, 185, 66, 0.5);
  }
  .dw-save-goal {
    border: 1px solid rgba(245, 185, 66, 0.4);
    background: rgba(245, 185, 66, 0.12);
    color: #f5b942;
    border-radius: 0.65rem;
    padding: 0.32rem 0.6rem;
    font: inherit;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
  }
  .dw-save-goal:disabled { opacity: 0.45; cursor: not-allowed; }
  .dw-close {
    position: absolute;
    top: 0.7rem;
    right: 0.75rem;
    width: 1.85rem;
    height: 1.85rem;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 999px;
    background: transparent;
    color: #94a3b8;
    font: inherit;
    font-size: 1.15rem;
    line-height: 1;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    z-index: 4;
  }
  .dw-close:hover {
    color: #f1f5f9;
    border-color: rgba(245, 185, 66, 0.4);
    background: rgba(255, 255, 255, 0.04);
  }
  .dw-timesheet {
    margin-top: 0.5rem;
    border: 1px solid rgba(255, 255, 255, 0.06);
    background: #080c16;
    border-radius: 0.85rem;
    padding: 0.45rem 0.6rem 0.5rem;
  }
  .dw-timesheet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 0.35rem;
  }
  .dw-timesheet-head .dw-col-label { margin-bottom: 0; }
  .dw-today-ticker {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.22rem 0.55rem;
    border-radius: 999px;
    border: 1px solid rgba(245, 185, 66, 0.28);
    background: rgba(245, 185, 66, 0.08);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
  }
  .dw-today-ticker.is-live {
    border-color: rgba(52, 211, 153, 0.4);
    box-shadow: 0 0 12px rgba(52, 211, 153, 0.18);
  }
  .dw-today-label {
    font-size: 9px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #94a3b8;
    font-weight: 700;
  }
  .dw-today-value {
    font-size: 12px;
    font-weight: 800;
    color: #f5b942;
  }
  .dw-live-dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: #34d399;
    box-shadow: 0 0 8px rgba(52, 211, 153, 0.7);
    animation: dw-logo-pulse 1.6s ease-in-out infinite;
  }
  .dw-week-grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 0.35rem;
  }
  .dw-week-grid li {
    display: grid;
    gap: 0.2rem;
    justify-items: center;
    padding: 0.28rem 0.15rem;
    border-radius: 0.55rem;
    border: 1px solid rgba(255, 255, 255, 0.05);
    background: rgba(6, 9, 17, 0.65);
  }
  .dw-week-grid li.is-today {
    border-color: rgba(245, 185, 66, 0.45);
    background: rgba(245, 185, 66, 0.08);
  }
  .dw-week-day {
    font-size: 9px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: #64748b;
    font-weight: 700;
    font-family: "JetBrains Mono", ui-monospace, monospace;
  }
  .dw-week-grid li.is-today .dw-week-day { color: #f5b942; }
  .dw-week-time {
    font-size: 10px;
    font-weight: 700;
    color: #cbd5e1;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 640px) {
    .dw-week-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  .dw-actions {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    margin-top: 0.5rem;
  }
  .dw-primary {
    flex: 1 1 auto;
    min-width: min(100%, 14rem);
    border: 0;
    border-radius: 0.85rem;
    background: #f5b942;
    color: #060911;
    font: inherit;
    font-size: 13px;
    font-weight: 800;
    padding: 0.48rem 1rem;
    cursor: pointer;
    letter-spacing: 0.02em;
  }
  .dw-primary:hover { background: #fbbf24; }
  .dw-primary.is-out {
    background: #e11d48;
    color: #fff;
    border: 0;
  }
  .dw-primary.is-out:hover {
    background: #be123c;
    color: #fff;
  }
  .dw-help {
    width: 1.35rem;
    height: 1.35rem;
    flex: 0 0 auto;
    border-radius: 999px;
    border: 1px solid rgba(148, 163, 184, 0.28);
    background: transparent;
    color: #64748b;
    font: inherit;
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    opacity: 0.7;
  }
  .dw-help:hover {
    opacity: 1;
    color: #94a3b8;
    border-color: rgba(148, 163, 184, 0.45);
    background: rgba(255, 255, 255, 0.04);
  }
  .dw-ghost {
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 0.85rem;
    background: transparent;
    color: #94a3b8;
    font: inherit;
    font-size: 11px;
    font-weight: 600;
    padding: 0.7rem 0.95rem;
    cursor: pointer;
  }
  .dw-ghost:hover { color: #f5b942; border-color: rgba(245, 185, 66, 0.35); }
  .dw-help-copy {
    margin: 0.65rem 0 0;
    font-size: 11px;
    color: #94a3b8;
    line-height: 1.5;
    border-left: 2px solid rgba(245, 185, 66, 0.45);
    padding-left: 0.75rem;
  }
  .dw-recurring-backdrop {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    background: rgba(6, 9, 17, 0.55);
    z-index: 6;
  }
  .dw-recurring-card {
    width: min(22rem, 100%);
    border: 1px solid rgba(245, 185, 66, 0.4);
    background: rgba(12, 18, 32, 0.96);
    border-radius: 1rem;
    padding: 1.1rem 1.15rem;
    box-shadow: 0 18px 40px rgba(0,0,0,0.45);
  }
  .dw-recurring-q {
    margin: 0.55rem 0 0;
    font-size: 13px;
    color: #e2e8f0;
    line-height: 1.45;
  }
  .dw-recurring-actions {
    display: grid;
    gap: 0.45rem;
    margin-top: 1rem;
  }
  .tabular { font-variant-numeric: tabular-nums; }
  @keyframes dw-fade-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes dw-scale-in {
    from { opacity: 0; transform: scale(0.96) translateY(8px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
  @keyframes dw-delta-zoom {
    0%   { opacity: 0; transform: scale(0.72); box-shadow: 0 0 0 0 rgba(245,185,66,0); }
    30%  { opacity: 1; transform: scale(1.16); box-shadow: 0 0 0 1px rgba(245,185,66,0.55), 0 0 28px rgba(245,185,66,0.55); }
    48%  { transform: scale(0.94); }
    68%  { transform: scale(1.07); box-shadow: 0 0 0 1px rgba(245,185,66,0.45), 0 0 20px rgba(245,185,66,0.4); }
    100% { opacity: 1; transform: scale(1); box-shadow: 0 0 0 1px rgba(245,185,66,0.35), 0 0 14px rgba(245,185,66,0.22); }
  }
  .dw-delta-zoom {
    animation: dw-delta-zoom 1.35s cubic-bezier(0.16, 1, 0.3, 1) both;
    animation-delay: 550ms;
  }
  @keyframes dw-toast-up {
    0% { opacity: 0; transform: translateY(8px); }
    18% { opacity: 1; transform: translateY(0); }
    100% { opacity: 0; transform: translateY(-28px); }
  }
`;

export default DailyWelcomeModal;
