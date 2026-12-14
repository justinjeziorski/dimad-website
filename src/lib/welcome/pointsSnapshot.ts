/** Persist last-seen points so the briefing can animate the delta. */

export const LAST_LOGIN_POINTS_KEY = "dimad_last_login_points";
export const DAILY_BRIEFING_DAY_KEY = "dimad_daily_briefing_day";

export function dayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function hasLastLoginPointsSnapshot(): boolean {
  try {
    const raw = localStorage.getItem(LAST_LOGIN_POINTS_KEY);
    return raw != null && raw !== "" && Number.isFinite(Number(raw));
  } catch {
    return false;
  }
}

export function readLastLoginPoints(): number {
  try {
    const n = Number(localStorage.getItem(LAST_LOGIN_POINTS_KEY));
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

export function writeLastLoginPoints(points: number): void {
  try {
    localStorage.setItem(LAST_LOGIN_POINTS_KEY, String(Math.max(0, Math.round(points))));
  } catch {
    /* ignore */
  }
  try {
    const raw = JSON.parse(localStorage.getItem("dimad_user") || "{}") || {};
    raw.lastLoginPoints = Math.max(0, Math.round(points));
    localStorage.setItem("dimad_user", JSON.stringify(raw));
  } catch {
    /* ignore */
  }
}

export function readCurrentPoints(): number {
  try {
    const eng = (window as Window & { DIM_ENGINE?: { user?: { totalDimBalance?: number } } })
      .DIM_ENGINE;
    const n = Number(eng?.user?.totalDimBalance);
    if (Number.isFinite(n) && n >= 0) return n;
  } catch {
    /* ignore */
  }
  try {
    const n = Number(localStorage.getItem("dimad_points_balance"));
    if (Number.isFinite(n) && n >= 0) return n;
  } catch {
    /* ignore */
  }
  try {
    const n = Number(localStorage.getItem(LAST_LOGIN_POINTS_KEY));
    if (Number.isFinite(n) && n >= 0) return n;
  } catch {
    /* ignore */
  }
  try {
    const raw = JSON.parse(localStorage.getItem("dimad_user") || "{}") || {};
    const n = Number(raw.lastLoginPoints);
    if (Number.isFinite(n) && n >= 0) return n;
  } catch {
    /* ignore */
  }
  return 0;
}

/** Welcome UI must not mint DIM. Credits belong on the server ledger. */
export function mintWelcomePoints(_amount: number, _reason: string): number {
  return 0;
}

export function readStreakDays(): number {
  try {
    const clock = (window as Window & { CLOCK_IN?: { yearDays?: () => number } }).CLOCK_IN;
    if (clock?.yearDays) return clock.yearDays();
  } catch {
    /* ignore */
  }
  try {
    const eng = (window as Window & { DIM_ENGINE?: { user?: { streakDays?: number } } }).DIM_ENGINE;
    return Number(eng?.user?.streakDays) || 0;
  } catch {
    return 0;
  }
}

export function hasSeenBriefingToday(): boolean {
  try {
    return localStorage.getItem(DAILY_BRIEFING_DAY_KEY) === dayKey();
  } catch {
    return false;
  }
}

export function markBriefingSeenToday(): void {
  try {
    localStorage.setItem(DAILY_BRIEFING_DAY_KEY, dayKey());
  } catch {
    /* ignore */
  }
}

/**
 * Optional sandbox helper only. Opt-in with localStorage `dimad_demo_points_delta=1`.
 * Never invents a mock balance in normal product flows.
 */
/** Demo point jumps are disabled. The briefing shows the ledger balance only. */
export function seedDemoPointsDelta(_amount = 150): { previous: number; current: number } | null {
  try {
    localStorage.removeItem("dimad_demo_points_delta");
    sessionStorage.removeItem("dimad_demo_points_session");
  } catch {
    /* ignore */
  }
  return null;
}

/** Clear leftover demo/mock point keys so UI reflects the real wallet. */
export function clearDemoPointsArtifacts(): void {
  try {
    sessionStorage.removeItem("dimad_demo_points_session");
  } catch {
    /* ignore */
  }
  try {
    if (localStorage.getItem("dimad_demo_points_delta") !== "1") {
      localStorage.removeItem("dimad_demo_points_delta");
    }
  } catch {
    /* ignore */
  }
}
