export type SopCadence = "daily" | "weekdays" | "weekly" | "monthly" | "once";

export type SopItem = {
  id: string;
  timeOfDay?: string;
  label: string;
  url?: string;
  note?: string;
  completedToday: boolean;
  completedAt?: string;
};

export type SopSection = {
  id: string;
  title: string;
  order: number;
  items: SopItem[];
};

export type SopTemplate = {
  id: string;
  title: string;
  cadence: SopCadence;
  resetHourLocal: number;
  sections: SopSection[];
  streakCount: number;
  lastCompletedDate?: string;
  createdAt: string;
  updatedAt: string;
};

export type SopCompletionLog = {
  date: string;
  completedCount: number;
  totalCount: number;
  completedItemIds: string[];
  finishedAt?: string;
};

export function newSopId(prefix = "sop") {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? `${prefix}_${crypto.randomUUID()}`
    : `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function countSopItems(sop: SopTemplate) {
  return sop.sections.reduce((sum, section) => sum + section.items.length, 0);
}

export function countCompletedToday(sop: SopTemplate) {
  return sop.sections.reduce(
    (sum, section) => sum + section.items.filter((item) => item.completedToday).length,
    0
  );
}

export function collectSectionUrls(section: SopSection) {
  return section.items.map((item) => item.url).filter((url): url is string => !!url);
}

/** Sort helper: HH:mm first, then Morning/Afternoon/Evening, then unlabeled. */
export function timeSortKey(value?: string) {
  const raw = String(value || "").trim();
  if (!raw) return 9000;
  const clock = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const lower = raw.toLowerCase();
  if (lower.startsWith("morn")) return 480;
  if (lower.startsWith("aft")) return 840;
  if (lower.startsWith("eve") || lower.startsWith("night")) return 1140;
  return 8000;
}

export function resetCompletedIfStale(sop: SopTemplate, today = localDateKey()): SopTemplate {
  if (sop.lastCompletedDate === today) return sop;
  const needsReset = sop.sections.some((section) =>
    section.items.some((item) => item.completedToday || item.completedAt)
  );
  if (!needsReset && !sop.lastCompletedDate) return sop;
  if (sop.lastCompletedDate && sop.lastCompletedDate >= today) return sop;
  return {
    ...sop,
    sections: sop.sections.map((section) => ({
      ...section,
      items: section.items.map((item) => ({
        ...item,
        completedToday: false,
        completedAt: undefined
      }))
    }))
  };
}

export function emptySop(partial?: Partial<SopTemplate>): SopTemplate {
  const now = new Date().toISOString();
  return {
    id: newSopId(),
    title: "Dimad SOP",
    cadence: "daily",
    resetHourLocal: 0,
    sections: [
      {
        id: newSopId("sec"),
        title: "Morning",
        order: 0,
        items: []
      }
    ],
    streakCount: 0,
    createdAt: now,
    updatedAt: now,
    ...partial
  };
}
