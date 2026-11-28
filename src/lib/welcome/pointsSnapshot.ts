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
    if (Number.isFinite(n)) return n;
  } catch {
    /* ignore */
  }
  try {
    const raw = JSON.parse(localStorage.getItem("dimad_user") || "{}") || {};
    const n = Number(raw.lastLoginPoints);
    if (Number.isFinite(n)) return n;
  } catch {
    /* ignore */
  }
  return 0;
}

export function mintWelcomePoints(amount: number, reason: string): number {
  try {
    const eng = (window as Window & {
      DIM_ENGINE?: {
        mintTokens?: (n: number, reason?: string) => number;
        user?: { totalDimBalance?: number };
      };
    }).DIM_ENGINE;
    if (eng?.mintTokens) {
      const minted = eng.mintTokens(amount, reason);
      try {
        window.dispatchEvent(
          new CustomEvent("dimad:points-changed", {
            detail: { balance: eng.user?.totalDimBalance }
          })
        );
      } catch {
        /* ignore */
      }
      return minted;
    }
  } catch {
    /* ignore */
  }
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
 * Sandbox helper: locks the visible “old” total, then adds `amount` so the
 * briefing rolls e.g. 18,400 → 18,550 with a +150 pill.
 * Disable with localStorage `dimad_demo_points_delta=0`.
 */
export function seedDemoPointsDelta(amount = 150): { previous: number; current: number } | null {
  try {
    if (localStorage.getItem("dimad_demo_points_delta") === "0") return null;
  } catch {
    /* continue */
  }

  const eng = (window as Window & {
    DIM_ENGINE?: {
      user?: { totalDimBalance?: number };
      updateUI?: () => void;
    };
  }).DIM_ENGINE;

  // Prefer a stable demo baseline the user recognizes from the UI.
  let previous = readCurrentPoints() || 18400;
  try {
    const flagged = sessionStorage.getItem("dimad_demo_points_session");
    if (flagged) {
      // Already minted this tab session — roll from (current - amount) → current.
      previous = Math.max(0, (Number(eng?.user?.totalDimBalance) || previous) - amount);
    } else {
      // First briefing this session: pin old total, then credit +amount.
      previous = Number(eng?.user?.totalDimBalance) || previous || 18400;
      writeLastLoginPoints(previous);
      if (eng?.user) {
        eng.user.totalDimBalance = previous + amount;
        try {
          eng.updateUI?.();
        } catch {
          /* ignore */
        }
      }
      sessionStorage.setItem("dimad_demo_points_session", "1");
      try {
        window.dispatchEvent(
          new CustomEvent("dimad:points-changed", {
            detail: { balance: previous + amount }
          })
        );
      } catch {
        /* ignore */
      }
    }
  } catch {
    previous = Math.max(0, previous - amount);
  }

  const current =
    Number(eng?.user?.totalDimBalance) ||
    previous + amount;

  writeLastLoginPoints(previous);
  try {
    localStorage.removeItem(DAILY_BRIEFING_DAY_KEY);
  } catch {
    /* ignore */
  }
  return { previous, current };
}
