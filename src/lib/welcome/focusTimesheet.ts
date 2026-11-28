/** Read weekly focus hours from the dashboard FOCUS_TIMER globals. */

export type WeekDayRow = {
  key: string;
  label: string;
  short: string;
  seconds: number;
  isToday: boolean;
};

declare global {
  interface Window {
    isTimerRunning?: boolean;
    FOCUS_TIMER?: {
      dayKey?: (d?: Date) => string;
      weekKey?: (d?: Date) => string;
      parseDayKey?: (key: string) => Date;
      snapshot?: () => {
        dailySeconds?: number;
        weeklySeconds?: number;
        log?: Record<string, number>;
        dayKey?: string;
      };
      dailySeconds?: number;
      log?: Record<string, number>;
    };
  }
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function dayKeyLocal(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function weekStartLocal(d = new Date()) {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() - ((copy.getDay() + 6) % 7)); // Monday
  return copy;
}

export function formatFocusHms(totalSeconds: number): string {
  const n = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const s = n % 60;
  return `${h}:${pad(m)}:${pad(s)}`;
}

export function isFocusTimerRunning(): boolean {
  try {
    return !!window.isTimerRunning;
  } catch {
    return false;
  }
}

export function readTodayFocusSeconds(): number {
  try {
    const snap = window.FOCUS_TIMER?.snapshot?.();
    if (snap && Number.isFinite(Number(snap.dailySeconds))) {
      return Math.max(0, Math.floor(Number(snap.dailySeconds)));
    }
    return Math.max(0, Math.floor(Number(window.FOCUS_TIMER?.dailySeconds) || 0));
  } catch {
    return 0;
  }
}

export function readWeeklyTimesheet(): WeekDayRow[] {
  const today =
    (typeof window.FOCUS_TIMER?.dayKey === "function"
      ? window.FOCUS_TIMER.dayKey()
      : dayKeyLocal()) || dayKeyLocal();

  let start: Date;
  try {
    if (typeof window.FOCUS_TIMER?.weekKey === "function") {
      const weekKey = window.FOCUS_TIMER.weekKey();
      start =
        typeof window.FOCUS_TIMER.parseDayKey === "function"
          ? window.FOCUS_TIMER.parseDayKey(weekKey)
          : weekStartLocal();
    } else {
      start = weekStartLocal();
    }
  } catch {
    start = weekStartLocal();
  }

  let log: Record<string, number> = {};
  let todaySeconds = 0;
  try {
    const snap = window.FOCUS_TIMER?.snapshot?.();
    log = { ...(snap?.log || window.FOCUS_TIMER?.log || {}) };
    todaySeconds = Math.max(0, Math.floor(Number(snap?.dailySeconds) || 0));
  } catch {
    log = {};
  }

  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return labels.map((short, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key =
      typeof window.FOCUS_TIMER?.dayKey === "function"
        ? window.FOCUS_TIMER.dayKey(d)
        : dayKeyLocal(d);
    const isToday = key === today;
    const seconds = isToday
      ? todaySeconds
      : Math.max(0, Math.floor(Number(log[key]) || 0));
    return {
      key,
      short,
      label: d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }),
      seconds,
      isToday
    };
  });
}
