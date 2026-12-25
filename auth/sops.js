/**
 * Daily Checklists & SOPs — lean Firestore + vanilla UI for Task Manager.
 * Avoids the heavy React/jsPDF/docx island that froze the dashboard.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  setDoc
} from "firebase/firestore";

const LS_KEY = "dimad_sops_v1";
const LS_LOGS_KEY = "dimad_sop_logs_v1";
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CADENCES = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
  { value: "on-demand", label: "On-Demand" }
];
const CADENCE_VALUES = CADENCES.map((row) => row.value);
const WEEKDAYS = [
  { value: "0", label: "Sunday" },
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" }
];
const TIME_PERIODS = ["Morning", "Afternoon", "Evening"];
const CUSTOM_TIME = "__custom__";

function cadenceLabel(value) {
  const found = CADENCES.find((row) => row.value === value);
  return found ? found.label : String(value || "Daily");
}

function normalizeCadence(value) {
  const raw = String(value || "").toLowerCase().trim();
  if (raw === "weekdays") return "daily";
  if (raw === "once" || raw === "on_demand" || raw === "ondemand") return "on-demand";
  if (CADENCE_VALUES.includes(raw)) return raw;
  return "daily";
}

function defaultPlacement() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return {
    addToCalendar: false,
    addToTaskManager: false,
    startDate: `${y}-${m}-${d}`,
    weekday: String(now.getDay()),
    dayOfMonth: String(Math.min(28, now.getDate())),
    month: String(now.getMonth() + 1),
    yearDay: String(now.getDate()),
    eventHour: "9",
    eventMinute: "00",
    eventAmPm: "AM"
  };
}

function ensurePlacement(raw) {
  return { ...defaultPlacement(), ...(raw && typeof raw === "object" ? raw : {}) };
}

function isNamedPeriod(value) {
  return TIME_PERIODS.includes(String(value || "").trim());
}

function timeModeOf(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (isNamedPeriod(raw)) return raw;
  return CUSTOM_TIME;
}

/** Parse stored time into 12h parts for the Custom controls. */
function parseCustomTime(value) {
  const raw = String(value || "").trim();
  const ampmMatch = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampmMatch) {
    let hour = Number(ampmMatch[1]);
    const minute = Number(ampmMatch[2]);
    const ampm = ampmMatch[3].toUpperCase();
    if (hour < 1) hour = 12;
    if (hour > 12) hour = ((hour - 1) % 12) + 1;
    return {
      hour12: String(hour),
      minute: String(Math.min(59, Math.max(0, minute))).padStart(2, "0"),
      ampm
    };
  }
  const clock = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (clock) {
    let hour24 = Number(clock[1]);
    const minute = Number(clock[2]);
    if (hour24 > 23) hour24 = 0;
    const ampm = hour24 >= 12 ? "PM" : "AM";
    let hour12 = hour24 % 12;
    if (hour12 === 0) hour12 = 12;
    return {
      hour12: String(hour12),
      minute: String(Math.min(59, Math.max(0, minute))).padStart(2, "0"),
      ampm
    };
  }
  return { hour12: "9", minute: "00", ampm: "AM" };
}

function formatCustomTime(hour12, minute, ampm) {
  let hour = Number(hour12) || 9;
  if (hour < 1) hour = 12;
  if (hour > 12) hour = ((hour - 1) % 12) + 1;
  let min = Number(minute);
  if (!Number.isFinite(min) || min < 0) min = 0;
  if (min > 59) min = 59;
  const meridiem = String(ampm || "AM").toUpperCase() === "PM" ? "PM" : "AM";
  return `${hour}:${String(min).padStart(2, "0")} ${meridiem}`;
}

function timeControlHtml(sectionId, item) {
  const mode = timeModeOf(item.timeOfDay);
  const custom = parseCustomTime(isNamedPeriod(item.timeOfDay) ? "" : item.timeOfDay);
  const modeOpts = [
    ["", "— time —"],
    ["Morning", "Morning"],
    ["Afternoon", "Afternoon"],
    ["Evening", "Evening"],
    [CUSTOM_TIME, "Select Time"]
  ]
    .map(
      ([value, label]) =>
        `<option value="${escapeHtml(value)}" ${mode === value ? "selected" : ""}>${escapeHtml(label)}</option>`
    )
    .join("");

  const hourOpts = Array.from({ length: 12 }, (_, i) => {
    const h = String(i + 1);
    return `<option value="${h}" ${custom.hour12 === h ? "selected" : ""}>${h}</option>`;
  }).join("");

  const minuteOpts = Array.from({ length: 12 }, (_, i) => {
    const m = String(i * 5).padStart(2, "0");
    return `<option value="${m}" ${custom.minute === m ? "selected" : ""}>${m}</option>`;
  }).join("");

  // Keep current minute if it isn't on the 5-min grid
  const minuteExtras =
    !["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"].includes(custom.minute)
      ? `<option value="${escapeHtml(custom.minute)}" selected>${escapeHtml(custom.minute)}</option>`
      : "";

  const softSelect =
    "bg-white/[0.03] ring-1 ring-white/[0.08] rounded-full px-2 py-1 text-[10px] text-slate-200 focus:outline-none focus:ring-amber-500/35";
  const customControls =
    mode === CUSTOM_TIME
      ? `<select data-item-field="customHour" data-section-id="${escapeHtml(sectionId)}" data-item-id="${escapeHtml(item.id)}" class="${softSelect}" title="Hour">${hourOpts}</select>
          <span class="text-slate-500 text-[10px]">:</span>
          <select data-item-field="customMinute" data-section-id="${escapeHtml(sectionId)}" data-item-id="${escapeHtml(item.id)}" class="${softSelect}" title="Minute">${minuteExtras}${minuteOpts}</select>
          <select data-item-field="customAmPm" data-section-id="${escapeHtml(sectionId)}" data-item-id="${escapeHtml(item.id)}" class="${softSelect}" title="AM/PM">
            <option value="AM" ${custom.ampm === "AM" ? "selected" : ""}>AM</option>
            <option value="PM" ${custom.ampm === "PM" ? "selected" : ""}>PM</option>
          </select>`
      : "";

  return `<div class="flex flex-wrap items-center gap-1 shrink-0">
    <select data-item-field="timeMode" data-section-id="${escapeHtml(sectionId)}" data-item-id="${escapeHtml(item.id)}" class="${softSelect} min-w-[5.5rem]">${modeOpts}</select>
    ${customControls}
  </div>`;
}

function db() {
  const firestore = window.DIMAD_FIREBASE?.db;
  if (!firestore) throw new Error("firebase_unavailable");
  return firestore;
}

function uid() {
  return window.DIMAD_FIREBASE?.auth?.currentUser?.uid || null;
}

function newId(prefix = "sop") {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? `${prefix}_${crypto.randomUUID()}`
    : `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripUndefined(value) {
  return JSON.parse(JSON.stringify(value));
}

function brandTitle(title) {
  return String(title || "")
    .replace(/\bDimad Daily Checklist\b/g, "dimad Daily Checklist")
    .replace(/\bDimad Checklist\b/g, "dimad Checklist")
    .replace(/\bDimad SOP\b/g, "dimad SOP");
}

function readLocal() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    let changed = false;
    const rows = parsed.map((row) => {
      if (!row || typeof row !== "object") return row;
      const nextTitle = brandTitle(row.title);
      if (nextTitle === row.title) return row;
      changed = true;
      return { ...row, title: nextTitle };
    });
    if (changed) writeLocal(rows);
    return rows;
  } catch {
    return [];
  }
}

function writeLocal(rows) {
  localStorage.setItem(LS_KEY, JSON.stringify(rows));
}

function persistLocal(sop) {
  const rows = readLocal();
  const idx = rows.findIndex((row) => row.id === sop.id);
  if (idx >= 0) rows[idx] = sop;
  else rows.unshift(sop);
  writeLocal(rows);
}

function readLocalLogs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_LOGS_KEY) || "{}");
    if (!parsed || typeof parsed !== "object") return {};
    let changed = false;
    Object.keys(parsed).forEach((sopId) => {
      const days = parsed[sopId];
      if (!days || typeof days !== "object") return;
      Object.keys(days).forEach((dateKey) => {
        const record = days[dateKey];
        if (!record || typeof record !== "object" || typeof record.title !== "string") return;
        const nextTitle = brandTitle(record.title);
        if (nextTitle !== record.title) {
          record.title = nextTitle;
          changed = true;
        }
      });
    });
    if (changed) writeLocalLogs(parsed);
    return parsed;
  } catch {
    return {};
  }
}

function writeLocalLogs(map) {
  localStorage.setItem(LS_LOGS_KEY, JSON.stringify(map || {}));
}

function persistLocalLog(sopId, record) {
  const map = readLocalLogs();
  const bucket = { ...(map[sopId] || {}) };
  bucket[record.date] = record;
  map[sopId] = bucket;
  writeLocalLogs(map);
}

function removeLocalLogs(sopId) {
  const map = readLocalLogs();
  delete map[sopId];
  writeLocalLogs(map);
}

/** "Nov 30, 2026 dimad Daily Checklist" */
function formatRecordTitle(dateKey, checklistTitle) {
  const parts = String(dateKey || "").split("-");
  if (parts.length !== 3) return String(checklistTitle || "Checklist");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  const mon = MONTH_SHORT[Math.max(0, Math.min(11, (m || 1) - 1))] || "Jan";
  return `${mon} ${d}, ${y} ${String(checklistTitle || "Checklist").trim()}`;
}

function blankSopRun(sop) {
  return {
    ...sop,
    sections: (sop.sections || []).map((section) => ({
      ...section,
      items: (section.items || []).map((item) => ({
        ...item,
        completedToday: false,
        completedAt: undefined
      }))
    }))
  };
}

function applyRunCompletions(sop, completedItemIds, completedAtById = {}) {
  const set = new Set(completedItemIds || []);
  return {
    ...sop,
    sections: (sop.sections || []).map((section) => ({
      ...section,
      items: (section.items || []).map((item) => {
        const done = set.has(item.id);
        return {
          ...item,
          completedToday: done,
          completedAt: done ? completedAtById[item.id] || item.completedAt || undefined : undefined
        };
      })
    }))
  };
}

function buildRunRecord(sop, dateKey, nowIso = new Date().toISOString()) {
  const completedItems = (sop.sections || []).flatMap((section) =>
    (section.items || []).filter((item) => item.completedToday)
  );
  const completedItemIds = completedItems.map((item) => item.id);
  const completedAtById = {};
  for (const item of completedItems) {
    if (item.completedAt) completedAtById[item.id] = item.completedAt;
  }
  const total = countItems(sop);
  const completedCount = completedItemIds.length;
  return stripUndefined({
    date: dateKey,
    title: formatRecordTitle(dateKey, sop.title),
    sopId: sop.id,
    completedCount,
    totalCount: total,
    completedItemIds,
    completedAtById,
    finishedAt: completedCount === total && total > 0 ? nowIso : undefined,
    updatedAt: nowIso
  });
}

function timeSortKey(value) {
  const raw = String(value || "").trim();
  if (!raw) return 9000;
  const ampm = raw.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (ampm) {
    let hour = Number(ampm[1]) % 12;
    if (ampm[3].toUpperCase() === "PM") hour += 12;
    return hour * 60 + Number(ampm[2]);
  }
  const clock = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const lower = raw.toLowerCase();
  if (lower.startsWith("morn")) return 480;
  if (lower.startsWith("aft")) return 840;
  if (lower.startsWith("eve") || lower.startsWith("night")) return 1140;
  return 8000;
}

function countItems(sop) {
  return (sop.sections || []).reduce((sum, section) => sum + (section.items || []).length, 0);
}

function countDone(sop) {
  return (sop.sections || []).reduce(
    (sum, section) => sum + (section.items || []).filter((item) => item.completedToday).length,
    0
  );
}

function itemCompletionDay(item) {
  if (!item?.completedAt) return null;
  const d = new Date(item.completedAt);
  if (Number.isNaN(d.getTime())) return null;
  return localDateKey(d);
}

/** Clear only completions from prior days — keep today's checkmarks. */
function resetIfStale(sop, today = localDateKey()) {
  let changed = false;
  const sections = (sop.sections || []).map((section) => ({
    ...section,
    items: (section.items || []).map((item) => {
      if (!item.completedToday && !item.completedAt) return item;
      const day = itemCompletionDay(item);
      if (day === today) {
        if (item.completedToday) return item;
        changed = true;
        return { ...item, completedToday: true };
      }
      // Legacy rows: completedToday without completedAt — keep if touched/finished today
      if (!day && item.completedToday && (sop.lastTouchedDate === today || sop.lastCompletedDate === today)) {
        return item;
      }
      changed = true;
      return { ...item, completedToday: false, completedAt: undefined };
    })
  }));
  if (!changed) return sop;
  return { ...sop, sections };
}

function normalizeKind(value) {
  return String(value || "").toLowerCase() === "sop" ? "sop" : "checklist";
}

function kindLabel(value) {
  return normalizeKind(value) === "sop" ? "SOP" : "Checklist";
}

function displayNote(note) {
  const raw = String(note || "").trim();
  if (!raw || /^n\/?a$/i.test(raw) || raw === "-" || raw === "—") return "";
  return raw;
}

function linkPillLabel(att) {
  if (att.type === "sop") return att.label || "Linked checklist";
  const raw = String(att.url || att.label || "").trim();
  if (!raw) return "Open";
  try {
    if (/^https?:\/\//i.test(raw)) return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    /* fall through */
  }
  return String(att.label || raw).replace(/^https?:\/\//i, "").replace(/^www\./, "").split("/")[0] || "Open";
}

function emptySop() {
  const now = new Date().toISOString();
  return {
    id: newId(),
    title: "dimad Checklist",
    kind: "checklist",
    cadence: "daily",
    resetHourLocal: 0,
    sections: [{ id: newId("sec"), title: "Morning", order: 0, items: [] }],
    streakCount: 0,
    placement: defaultPlacement(),
    createdAt: now,
    updatedAt: now
  };
}

function ensureAttachments(item) {
  const rows = Array.isArray(item?.attachments) ? item.attachments.slice() : [];
  if (item?.url && isValidHttps(item.url) && !rows.some((att) => att.type === "url" && att.url === item.url)) {
    rows.unshift({
      id: newId("att"),
      type: "url",
      label: item.url,
      url: item.url
    });
  }
  return rows;
}

function itemOpenUrls(item) {
  const urls = [];
  if (item?.url && isValidHttps(item.url)) urls.push(item.url);
  for (const att of ensureAttachments(item)) {
    if (att.url && isValidHttps(att.url) && !urls.includes(att.url)) urls.push(att.url);
  }
  return urls;
}

function listDimDrivePickerFiles() {
  if (typeof DIMDRIVE === "undefined" || !DIMDRIVE.load) return [];
  try {
    return (DIMDRIVE.load() || [])
      .filter((file) => file && !file.trashed)
      .map((file) => ({
        id: String(file.id),
        name: String(file.name || "Untitled"),
        type: String(file.type || "file"),
        downloadURL: file.downloadURL || file.url || "",
        contentType: file.contentType || file.mime || ""
      }));
  } catch {
    return [];
  }
}

function isDocAttachment(att) {
  const type = String(att.driveType || att.contentType || "").toLowerCase();
  const name = String(att.label || "").toLowerCase();
  return (
    att.type === "sop" ||
    type === "writespace" ||
    type === "notepad" ||
    type.includes("markdown") ||
    type.includes("text/") ||
    /\.(md|txt|doc|docx)$/i.test(name)
  );
}

async function uploadLocalAttachment(file) {
  const userId = uid();
  if (userId && window.DIMAD_DIMDRIVE?.uploadToDimDrive) {
    const meta = await window.DIMAD_DIMDRIVE.uploadToDimDrive(userId, file, "SOPs/attachments");
    return {
      id: newId("att"),
      type: "upload",
      label: meta.name || file.name,
      url: meta.downloadURL,
      driveFileId: meta.id,
      driveType: /\.pdf$/i.test(meta.name || "") ? "pdf" : "file",
      contentType: meta.contentType || file.type || ""
    };
  }
  // Offline fallback: keep a blob URL for this session only
  const url = URL.createObjectURL(file);
  return {
    id: newId("att"),
    type: "upload",
    label: file.name,
    url,
    contentType: file.type || "",
    driveType: /\.pdf$/i.test(file.name) ? "pdf" : "file"
  };
}

function openAttachment(att, ui) {
  if (!att) return;
  if (att.type === "sop" && att.sopId) {
    const target = (ui.sops || []).find((row) => row.id === att.sopId);
    if (target) {
      ui.activeId = target.id;
      ui.builderOpen = false;
      ui.attachPicker = null;
      ui.status = `Opened ${kindLabel(target.kind)}: ${target.title}`;
      ui.render();
      return;
    }
    ui.error = "Linked checklist/SOP not found.";
    ui.render();
    return;
  }

  if (att.driveFileId && typeof DIMDRIVE !== "undefined") {
    const file = typeof DIMDRIVE.get === "function" ? DIMDRIVE.get(att.driveFileId) : null;
    if (file?.type === "writespace" && typeof DIMDRIVE.openInWriteSpace === "function") {
      DIMDRIVE.openInWriteSpace(att.driveFileId);
      return;
    }
    if (file?.type === "notepad" && typeof DIMDRIVE.openInNotepad === "function") {
      DIMDRIVE.openInNotepad(att.driveFileId);
      return;
    }
    if (file?.downloadURL) {
      window.open(file.downloadURL, "_blank", "noopener,noreferrer");
      return;
    }
  }

  if (att.url) {
    if (isDocAttachment(att) && att.driveType === "writespace" && att.driveFileId && typeof DIMDRIVE?.openInWriteSpace === "function") {
      DIMDRIVE.openInWriteSpace(att.driveFileId);
      return;
    }
    window.open(att.url, "_blank", "noopener,noreferrer");
  }
}

function to24h(hour12, minute, ampm) {
  let hour = Number(hour12) || 9;
  const min = String(Number(minute) || 0).padStart(2, "0");
  const isPm = String(ampm || "AM").toUpperCase() === "PM";
  if (hour < 1) hour = 12;
  if (hour > 12) hour = ((hour - 1) % 12) + 1;
  let hour24 = hour % 12;
  if (isPm) hour24 += 12;
  return `${String(hour24).padStart(2, "0")}:${min}`;
}

function parseDateKey(key) {
  const parts = String(key || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return new Date();
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function addDays(date, days) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

/** Expand cadence + placement into concrete YYYY-MM-DD occurrence dates. */
function expandOccurrenceDates(cadence, placement, opts = {}) {
  const forCalendar = !!opts.forCalendar;
  const start = parseDateKey(placement.startDate || localDateKey());
  start.setHours(0, 0, 0, 0);
  const dates = [];
  const push = (d) => {
    if (d.getTime() < start.getTime() - 1) return;
    dates.push(localDateKey(d));
  };

  if (cadence === "on-demand") {
    push(start);
    return dates;
  }

  if (cadence === "daily") {
    const count = forCalendar ? 30 : 1;
    for (let i = 0; i < count; i += 1) push(addDays(start, i));
    return dates;
  }

  if (cadence === "weekly") {
    const want = Number(placement.weekday);
    const weekday = Number.isFinite(want) ? want : start.getDay();
    let cursor = new Date(start);
    while (cursor.getDay() !== weekday) cursor = addDays(cursor, 1);
    const count = forCalendar ? 12 : 1;
    for (let i = 0; i < count; i += 1) push(addDays(cursor, i * 7));
    return dates;
  }

  if (cadence === "monthly") {
    const day = Math.min(28, Math.max(1, Number(placement.dayOfMonth) || start.getDate()));
    const count = forCalendar ? 12 : 1;
    for (let i = 0; i < count; i += 1) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, day);
      if (d.getTime() < start.getTime()) continue;
      push(d);
      if (!forCalendar && dates.length) break;
    }
    // ensure at least one future monthly date
    if (!dates.length) {
      const d = new Date(start.getFullYear(), start.getMonth(), day);
      if (d.getTime() < start.getTime()) d.setMonth(d.getMonth() + 1);
      push(d);
    }
    return dates.slice(0, count);
  }

  if (cadence === "yearly") {
    const month = Math.min(12, Math.max(1, Number(placement.month) || start.getMonth() + 1));
    const day = Math.min(28, Math.max(1, Number(placement.yearDay) || start.getDate()));
    const count = forCalendar ? 5 : 1;
    for (let i = 0; i < count + 1; i += 1) {
      const d = new Date(start.getFullYear() + i, month - 1, day);
      if (d.getTime() < start.getTime()) continue;
      push(d);
      if (dates.length >= count) break;
    }
    return dates;
  }

  push(start);
  return dates;
}

function syncSopToCalendar(sop) {
  if (typeof DIMAD_CAL === "undefined" || !DIMAD_CAL.load || !DIMAD_CAL.persist) return 0;
  const placement = ensurePlacement(sop.placement);
  let rows = DIMAD_CAL.load().filter((ev) => ev.sopId !== sop.id);
  if (!placement.addToCalendar) {
    DIMAD_CAL.persist(rows);
    if (typeof DIMAD_CAL.refreshViews === "function") DIMAD_CAL.refreshViews();
    return 0;
  }
  const dates = expandOccurrenceDates(normalizeCadence(sop.cadence), placement, { forCalendar: true });
  const startTime = to24h(placement.eventHour, placement.eventMinute, placement.eventAmPm);
  const endTime =
    typeof DIMAD_CAL.calculateEndTime === "function"
      ? DIMAD_CAL.calculateEndTime(startTime)
      : startTime;
  dates.forEach((date) => {
    rows.push({
      id: `sop_${sop.id}_${date}`,
      title: sop.title,
      date,
      startTime,
      endTime,
      time: startTime,
      type: "task",
      source: "SOP",
      sopId: sop.id,
      notes: `SOP · ${cadenceLabel(sop.cadence)} checklist`,
      reminder: "none",
      tone: "amber",
      reminded: false,
      cancelled: false
    });
  });
  DIMAD_CAL.persist(rows);
  if (typeof DIMAD_CAL.refreshViews === "function") DIMAD_CAL.refreshViews();
  try {
    window.dispatchEvent(new CustomEvent("dimad:calendar-refresh"));
  } catch {
    /* ignore */
  }
  return dates.length;
}

function syncSopToTaskManager(sop) {
  if (typeof TASK_MANAGER === "undefined") return 0;
  TASK_MANAGER.ensure();
  const placement = ensurePlacement(sop.placement);
  TASK_MANAGER.state.tasks = (TASK_MANAGER.state.tasks || []).filter((task) => task.sopId !== sop.id);
  if (!placement.addToTaskManager) {
    TASK_MANAGER.persist();
    TASK_MANAGER.render();
    return 0;
  }
  const dates = expandOccurrenceDates(normalizeCadence(sop.cadence), placement, { forCalendar: false });
  dates.forEach((date, index) => {
    TASK_MANAGER.state.tasks.push({
      id: `sop-task-${sop.id}-${date}-${index}`,
      title: `SOP: ${sop.title}`,
      completed: false,
      date,
      completedAt: "",
      sopId: sop.id
    });
  });
  TASK_MANAGER.persist();
  TASK_MANAGER.render();
  return dates.length;
}

function applySopPlacements(sop) {
  const calCount = syncSopToCalendar(sop);
  const taskCount = syncSopToTaskManager(sop);
  return { calCount, taskCount };
}

function sortedSections(sop) {
  return [...(sop.sections || [])]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((section) => ({
      ...section,
      items: [...(section.items || [])].sort(
        (a, b) => timeSortKey(a.timeOfDay) - timeSortKey(b.timeOfDay)
      )
    }));
}

function sectionUrls(section) {
  return (section.items || []).flatMap((item) => itemOpenUrls(item));
}

function isValidHttps(url) {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/** Smart paste: sections from # headers / TITLE: lines; bullets → items with URL/time. */
function parseSmartPaste(raw) {
  const URL_RE = /https?:\/\/[^\s)\]>"']+/gi;
  const TIME_RE = /\b(?:([01]?\d|2[0-3]):([0-5]\d)|morning|afternoon|evening|night)\b/i;
  const SECTION_RE = /^(?:#{1,3}\s+|section\s*:?\s*)(.+)$/i;
  const HEADER_HINT_RE = /^([A-Z][\w &/-]{2,40}):?\s*$/;

  const lines = String(raw || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const sections = [];
  let current = null;

  const ensure = (title = "General") => {
    if (!current) {
      current = { id: newId("sec"), title, order: sections.length, items: [] };
      sections.push(current);
    }
    return current;
  };

  for (const line of lines) {
    const sectionMatch = line.match(SECTION_RE);
    if (sectionMatch) {
      current = {
        id: newId("sec"),
        title: sectionMatch[1].trim().replace(/:$/, ""),
        order: sections.length,
        items: []
      };
      sections.push(current);
      continue;
    }
    if (HEADER_HINT_RE.test(line) && !URL_RE.test(line) && line.length < 48) {
      current = {
        id: newId("sec"),
        title: line.replace(/:$/, "").trim(),
        order: sections.length,
        items: []
      };
      sections.push(current);
      continue;
    }

    const urls = [...line.matchAll(URL_RE)]
      .map((m) => m[0].replace(/[.,);]+$/g, ""))
      .filter(isValidHttps);
    const timeMatch = line.match(TIME_RE);
    let label = line.replace(/^[-*•\d.)]+\s+/, "").trim();
    for (const url of urls) label = label.replace(url, "").trim();
    if (timeMatch) label = label.replace(timeMatch[0], "").trim();
    label = label.replace(/^[-–—|:]+/, "").replace(/[-–—|:]+$/, "").trim();
    if (!label && urls[0]) label = "Open link";
    if (!label) continue;

    ensure().items.push({
      id: newId("item"),
      label,
      url: urls[0],
      timeOfDay: timeMatch
        ? /^\d/.test(timeMatch[0])
          ? timeMatch[0]
          : timeMatch[0][0].toUpperCase() + timeMatch[0].slice(1).toLowerCase()
        : undefined,
      note: urls.length > 1 ? `Also: ${urls.slice(1).join(" · ")}` : undefined,
      completedToday: false
    });
  }

  if (!sections.length) {
    return [{ id: newId("sec"), title: "General", order: 0, items: [] }];
  }
  return sections.map((section, order) => ({ ...section, order }));
}

function sopToMarkdown(sop) {
  const lines = [`# ${sop.title}`, "", `Cadence: ${sop.cadence}`, `Streak: ${sop.streakCount || 0}`, ""];
  for (const section of sortedSections(sop)) {
    lines.push(`## ${section.title}`, "");
    for (const item of section.items) {
      const mark = item.completedToday ? "x" : " ";
      const time = item.timeOfDay ? ` _( ${item.timeOfDay} )_` : "";
      const link = item.url ? ` — [link](${item.url})` : "";
      const note = item.note ? `\n  - ${item.note}` : "";
      lines.push(`- [${mark}] ${item.label}${time}${link}${note}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

async function listSops() {
  const today = localDateKey();
  const userId = uid();
  if (!userId) return readLocal().map((sop) => resetIfStale(sop, today));
  try {
    const snap = await getDocs(
      query(collection(db(), "users", userId, "sops"), orderBy("updatedAt", "desc"))
    );
    const rows = snap.docs.map((row) => {
      const data = row.data();
      return resetIfStale(
        {
          id: row.id,
          ...data,
          title: brandTitle(data.title),
          kind: normalizeKind(data.kind),
          cadence: normalizeCadence(data.cadence),
          placement: ensurePlacement(data.placement)
        },
        today
      );
    });
    writeLocal(rows);
    return rows;
  } catch {
    return readLocal().map((sop) =>
      resetIfStale(
        {
          ...sop,
          kind: normalizeKind(sop.kind),
          cadence: normalizeCadence(sop.cadence),
          placement: ensurePlacement(sop.placement)
        },
        today
      )
    );
  }
}

async function saveSop(sop) {
  const next = stripUndefined({ ...sop, updatedAt: new Date().toISOString() });
  const userId = uid();
  if (userId) {
    try {
      await setDoc(doc(db(), "users", userId, "sops", next.id), next, { merge: true });
    } catch (err) {
      console.warn("SOP cloud save failed; kept locally", err);
    }
  }
  persistLocal(next);
  return next;
}

async function listRecords(sopId) {
  const userId = uid();
  if (userId) {
    try {
      const snap = await getDocs(
        query(collection(db(), "users", userId, "sops", sopId, "logs"), orderBy("date", "desc"))
      );
      const rows = snap.docs.map((row) => {
        const data = row.data() || {};
        return {
          id: row.id,
          date: data.date || row.id,
          title: brandTitle(data.title || formatRecordTitle(data.date || row.id, "")),
          completedCount: data.completedCount || 0,
          totalCount: data.totalCount || 0,
          completedItemIds: data.completedItemIds || [],
          completedAtById: data.completedAtById || {},
          finishedAt: data.finishedAt,
          updatedAt: data.updatedAt
        };
      });
      const map = readLocalLogs();
      map[sopId] = Object.fromEntries(rows.map((row) => [row.date, row]));
      writeLocalLogs(map);
      return rows;
    } catch (err) {
      console.warn("SOP records cloud load failed; using local", err);
    }
  }
  const bucket = readLocalLogs()[sopId] || {};
  return Object.values(bucket).sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

async function saveRunRecord(sop, dateKey) {
  const record = buildRunRecord(sop, dateKey);
  persistLocalLog(sop.id, record);
  const userId = uid();
  if (userId) {
    try {
      await setDoc(doc(db(), "users", userId, "sops", sop.id, "logs", dateKey), record, { merge: true });
    } catch (err) {
      console.warn("SOP record cloud save failed; kept locally", err);
    }
  }
  return record;
}

async function deleteSopRecords(sopId) {
  const userId = uid();
  if (userId) {
    try {
      const snap = await getDocs(collection(db(), "users", userId, "sops", sopId, "logs"));
      await Promise.all(snap.docs.map((row) => deleteDoc(row.ref)));
    } catch (err) {
      console.warn("SOP records cloud delete failed", err);
    }
  }
  removeLocalLogs(sopId);
}

async function deleteSop(sopId) {
  await deleteSopRecords(sopId);
  const userId = uid();
  if (userId) {
    try {
      await deleteDoc(doc(db(), "users", userId, "sops", sopId));
    } catch (err) {
      console.warn("SOP cloud delete failed; removed locally", err);
    }
  }
  writeLocal(readLocal().filter((row) => row.id !== sopId));
}

/**
 * Toggle an item on a dated run. Saves the dated record on first change.
 * When dateKey is today, also updates the live SOP template progress.
 */
async function toggleItem(sop, itemId, completed, dateKey = localDateKey()) {
  const today = localDateKey();
  const nowIso = new Date().toISOString();
  let run = {
    ...sop,
    sections: (sop.sections || []).map((section) => ({
      ...section,
      items: (section.items || []).map((item) =>
        item.id === itemId
          ? { ...item, completedToday: completed, completedAt: completed ? nowIso : undefined }
          : item
      )
    }))
  };

  const record = await saveRunRecord(run, dateKey);

  let next = run;
  if (dateKey === today) {
    next = {
      ...run,
      lastTouchedDate: today,
      updatedAt: nowIso
    };
    const total = countItems(next);
    const completedCount = countDone(next);
    if (completedCount === total && total > 0) {
      const alreadyToday = next.lastCompletedDate === today;
      next = {
        ...next,
        lastCompletedDate: today,
        streakCount: alreadyToday ? next.streakCount || 0 : (next.streakCount || 0) + 1
      };
    } else if (next.lastCompletedDate === today && completedCount < total) {
      next = { ...next, lastCompletedDate: today };
    }
    await saveSop(next);
  }

  return { sop: next, record };
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadMarkdown(sop) {
  const md = sopToMarkdown(sop);
  downloadBlob(
    `${(sop.title || "sop").replace(/[^\w\-]+/g, "_")}.md`,
    new Blob([md], { type: "text/markdown;charset=utf-8" })
  );
}

function downloadPrintablePdf(sop) {
  const sectionsHtml = sortedSections(sop)
    .map((section) => {
      const items = section.items
        .map((item) => {
          const link = item.url
            ? ` <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.url)}</a>`
            : "";
          const time = item.timeOfDay ? ` <em>${escapeHtml(item.timeOfDay)}</em>` : "";
          const note = item.note ? `<div style="color:#555;font-size:12px;margin-left:18px">${escapeHtml(item.note)}</div>` : "";
          return `<li>${item.completedToday ? "☑" : "☐"} ${escapeHtml(item.label)}${time}${link}${note}</li>`;
        })
        .join("");
      return `<h2>${escapeHtml(section.title)}</h2><ul>${items}</ul>`;
    })
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(sop.title)}</title>
    <style>body{font-family:Georgia,serif;max-width:720px;margin:40px auto;color:#111;line-height:1.45}h1{font-size:28px}h2{font-size:18px;margin-top:28px;border-bottom:1px solid #ddd;padding-bottom:4px}a{color:#1d4ed8}</style></head>
    <body><h1>${escapeHtml(sop.title)}</h1>
    <p>${escapeHtml(sop.cadence)} · ${countDone(sop)}/${countItems(sop)} · streak ${sop.streakCount || 0}</p>
    ${sectionsHtml}
    <script>window.onload=function(){window.print()}<\/script></body></html>`;

  const win = window.open("", "_blank", "noopener,noreferrer,width=820,height=900");
  if (!win) {
    downloadMarkdown(sop);
    return;
  }
  win.document.write(html);
  win.document.close();
}

function downloadWordHtml(sop) {
  // Lightweight Word-compatible HTML (no docx dependency).
  const body = sortedSections(sop)
    .map((section) => {
      const items = section.items
        .map((item) => {
          const link = item.url ? ` — <a href="${escapeHtml(item.url)}">${escapeHtml(item.url)}</a>` : "";
          return `<p>${item.completedToday ? "[x]" : "[ ]"} ${escapeHtml(item.label)}${item.timeOfDay ? " (" + escapeHtml(item.timeOfDay) + ")" : ""}${link}</p>`;
        })
        .join("");
      return `<h2>${escapeHtml(section.title)}</h2>${items}`;
    })
    .join("");
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escapeHtml(sop.title)}</title></head><body><h1>${escapeHtml(sop.title)}</h1>${body}</body></html>`;
  downloadBlob(
    `${(sop.title || "sop").replace(/[^\w\-]+/g, "_")}.doc`,
    new Blob(["\ufeff", html], { type: "application/msword" })
  );
}

function saveToWriteSpace(sop) {
  if (typeof DIMDRIVE === "undefined" || !DIMDRIVE.upsertWriteSpace) {
    throw new Error("WriteSpace unavailable");
  }
  const md = sopToMarkdown(sop);
  DIMDRIVE.upsertWriteSpace({
    name: sop.title,
    title: sop.title,
    subtitle: `${sop.cadence} checklist · streak ${sop.streakCount || 0}`,
    bodyText: md,
    bodyHtml: md
      .split("\n")
      .map((line) => `<p>${escapeHtml(line) || "&nbsp;"}</p>`)
      .join(""),
    layoutStyle: "word",
    fontFamily: "Calibri",
    fontSize: "11"
  });
}

async function saveToDimDrive(sop) {
  const userId = uid();
  if (!userId) throw new Error("Sign in to save to dimDrive");
  const api = window.DIMAD_DIMDRIVE;
  if (!api?.uploadToDimDrive) throw new Error("dimDrive unavailable");
  const md = sopToMarkdown(sop);
  const file = new File([md], `${(sop.title || "sop").replace(/[^\w\-]+/g, "_")}.md`, {
    type: "text/markdown"
  });
  await api.uploadToDimDrive(userId, file, "SOPs");
}

const SOP_UI = {
  root: null,
  sops: [],
  activeId: null,
  activeDate: null,
  records: [],
  settingsOpen: false,
  exportOpen: false,
  recordsPanel: false,
  view: "list", // list | runner
  loading: false,
  error: "",
  builderOpen: false,
  draft: null,
  smartOn: false,
  paste: "",
  deleteConfirm: null, // sop pending delete
  status: "",
  bound: false,
  attachPicker: null, // { sectionId, itemId, mode: 'dimdrive'|'sop'|'url' }
  attachUrlDraft: "",
  toggleChain: Promise.resolve(),

  async mount(force) {
    const el = document.getElementById("sop-workspace-root");
    if (!el) return;
    this.root = el;
    if (!force && el.dataset.sopMounted === "1" && this.bound) {
      this.render();
      return;
    }
    el.dataset.sopMounted = "1";
    this.bind();
    this.loading = true;
    this.render();
    try {
      this.sops = await listSops();
      // Persist day resets when signed in
      const today = localDateKey();
      for (const sop of this.sops) {
        const fresh = resetIfStale(sop, today);
        if (fresh !== sop) {
          await saveSop(fresh);
        }
      }
      this.sops = await listSops();
      // Stay on the list until the user opens a checklist/SOP
      if (this.view === "runner" && this.activeId && this.sops.some((s) => s.id === this.activeId)) {
        await this.loadRecords(this.activeId);
      } else {
        this.view = "list";
        this.activeId = null;
        this.activeDate = null;
        this.records = [];
      }
      this.error = "";
    } catch (err) {
      this.error = err?.message || "Could not load SOPs";
    } finally {
      this.loading = false;
      this.render();
    }
  },

  bind() {
    if (this.bound || !this.root) return;
    this.bound = true;
    this.root.addEventListener("click", (event) => this.onClick(event));
    this.root.addEventListener("change", (event) => this.onChange(event));
    this.root.addEventListener("input", (event) => this.onInput(event));
    this.root.addEventListener("submit", (event) => {
      event.preventDefault();
    });
    if (!document.getElementById("sop-attach-file-input")) {
      const input = document.createElement("input");
      input.type = "file";
      input.id = "sop-attach-file-input";
      input.className = "hidden";
      input.multiple = true;
      input.addEventListener("change", () => void this.onAttachFiles(input));
      document.body.appendChild(input);
    }
  },

  findDraftItem(sectionId, itemId) {
    const section = this.draft?.sections?.find((row) => row.id === sectionId);
    const item = section?.items?.find((row) => row.id === itemId);
    return { section, item };
  },

  async onAttachFiles(input) {
    const picker = this.attachPicker;
    if (!picker || !this.draft) return;
    const { item } = this.findDraftItem(picker.sectionId, picker.itemId);
    if (!item) return;
    const files = [...(input.files || [])];
    input.value = "";
    if (!files.length) return;
    try {
      item.attachments = ensureAttachments(item);
      for (const file of files) {
        const att = await uploadLocalAttachment(file);
        item.attachments.push(att);
      }
      this.attachPicker = null;
      this.status = `Attached ${files.length} file${files.length === 1 ? "" : "s"}`;
      this.render();
    } catch (err) {
      this.error = err?.message || "Upload failed";
      this.render();
    }
  },

  active() {
    if (!this.activeId) return null;
    return this.sops.find((sop) => sop.id === this.activeId) || null;
  },

  async loadRecords(sopId) {
    this.records = await listRecords(sopId);
  },

  activeRecord() {
    const dateKey = this.activeDate || localDateKey();
    return (this.records || []).find((row) => row.date === dateKey) || null;
  },

  /** Template + completions for the open date (blank until first autosave). */
  displayRun() {
    const sop = this.active();
    if (!sop) return null;
    const dateKey = this.activeDate || localDateKey();
    const today = localDateKey();
    const record = this.activeRecord();
    if (record) {
      return applyRunCompletions(sop, record.completedItemIds, record.completedAtById || {});
    }
    if (dateKey === today) {
      // No record yet → blank checklist for today
      return blankSopRun(sop);
    }
    return blankSopRun(sop);
  },

  async openSop(sopId, dateKey = localDateKey()) {
    this.activeId = sopId;
    this.activeDate = dateKey || localDateKey();
    this.view = "runner";
    this.settingsOpen = false;
    this.exportOpen = false;
    this.recordsPanel = false;
    this.deleteConfirm = null;
    this.status = "";
    await this.loadRecords(sopId);
    // Migrate legacy in-SOP completions into today's dated record once
    const today = localDateKey();
    if (this.activeDate === today) {
      const sop = this.sops.find((row) => row.id === sopId);
      const fresh = sop ? resetIfStale(sop, today) : null;
      const hasToday = (this.records || []).some((row) => row.date === today);
      if (fresh && !hasToday && countDone(fresh) > 0) {
        const record = await saveRunRecord(fresh, today);
        this.records = [record, ...(this.records || []).filter((row) => row.date !== today)];
      }
    }
    this.render();
  },

  async onClick(event) {
    const btn = event.target.closest("[data-sop-action]");
    if (!btn || !this.root.contains(btn)) return;
    const action = btn.getAttribute("data-sop-action");
    const sopId = btn.getAttribute("data-sop-id");
    const itemId = btn.getAttribute("data-item-id");
    const sectionId = btn.getAttribute("data-section-id");
    const dateKey = btn.getAttribute("data-date") || localDateKey();

    try {
      if (action === "create") {
        this.openBuilder(null);
      } else if (action === "edit") {
        this.settingsOpen = false;
        this.exportOpen = false;
        this.openBuilder(this.active());
      } else if (action === "back-list") {
        this.view = "list";
        this.activeId = null;
        this.activeDate = null;
        this.records = [];
        this.settingsOpen = false;
        this.exportOpen = false;
        this.recordsPanel = false;
        this.deleteConfirm = null;
        this.render();
      } else if (action === "open") {
        await this.openSop(sopId, localDateKey());
      } else if (action === "settings-toggle") {
        this.settingsOpen = !this.settingsOpen;
        this.exportOpen = false;
        this.render();
      } else if (action === "settings-close") {
        this.settingsOpen = false;
        this.exportOpen = false;
        this.render();
      } else if (action === "records-open") {
        this.settingsOpen = false;
        this.exportOpen = false;
        this.recordsPanel = true;
        this.render();
      } else if (action === "records-close") {
        this.recordsPanel = false;
        this.render();
      } else if (action === "back-current") {
        this.activeDate = localDateKey();
        this.recordsPanel = false;
        this.settingsOpen = false;
        this.exportOpen = false;
        this.render();
      } else if (action === "open-record") {
        this.activeDate = dateKey;
        this.recordsPanel = false;
        this.settingsOpen = false;
        this.exportOpen = false;
        this.render();
      } else if (action === "select") {
        await this.openSop(sopId, localDateKey());
      } else if (action === "open-attachment") {
        const sop = this.displayRun() || this.active();
        const item = sop?.sections?.flatMap((s) => s.items || []).find((i) => i.id === itemId);
        const att = ensureAttachments(item || {}).find((row) => row.id === btn.getAttribute("data-att-id"));
        openAttachment(att, this);
      } else if (action === "toggle") {
        // Queue toggles so rapid clicks don't overwrite earlier checkmarks
        this.toggleChain = this.toggleChain
          .catch(() => {})
          .then(async () => {
            const template = this.sops.find((row) => row.id === sopId);
            if (!template) return;
            const runDate = this.activeDate || localDateKey();
            const display = this.displayRun();
            const item = display?.sections?.flatMap((s) => s.items || []).find((i) => i.id === itemId);
            if (!item) return;
            const { sop: next, record } = await toggleItem(
              applyRunCompletions(
                template,
                (display.sections || []).flatMap((s) =>
                  (s.items || []).filter((row) => row.completedToday).map((row) => row.id)
                ),
                Object.fromEntries(
                  (display.sections || []).flatMap((s) =>
                    (s.items || [])
                      .filter((row) => row.completedToday && row.completedAt)
                      .map((row) => [row.id, row.completedAt])
                  )
                )
              ),
              itemId,
              !item.completedToday,
              runDate
            );
            if (runDate === localDateKey()) {
              this.sops = this.sops.map((row) => (row.id === next.id ? next : row));
            }
            const others = (this.records || []).filter((row) => row.date !== record.date);
            this.records = [record, ...others].sort((a, b) => String(b.date).localeCompare(String(a.date)));
            this.status = `Saved ${record.title}`;
            this.render();
          });
        await this.toggleChain;
      } else if (action === "open-section-links") {
        const sop = this.displayRun() || this.active();
        const section = sop?.sections?.find((s) => s.id === sectionId);
        const urls = section ? sectionUrls(section) : [];
        urls.forEach((url, i) => {
          setTimeout(() => window.open(url, "_blank", "noopener,noreferrer"), i * 120);
        });
      } else if (action === "delete") {
        const sop = this.active() || this.sops.find((row) => row.id === sopId);
        if (!sop) return;
        this.settingsOpen = false;
        this.exportOpen = false;
        this.deleteConfirm = sop;
        this.render();
      } else if (action === "delete-cancel") {
        this.deleteConfirm = null;
        this.render();
      } else if (action === "delete-confirm") {
        const sop = this.deleteConfirm;
        if (!sop) return;
        await deleteSop(sop.id);
        applySopPlacements({
          ...sop,
          placement: { ...ensurePlacement(sop.placement), addToCalendar: false, addToTaskManager: false }
        });
        this.sops = this.sops.filter((row) => row.id !== sop.id);
        this.deleteConfirm = null;
        this.view = "list";
        this.activeId = null;
        this.activeDate = null;
        this.records = [];
        this.settingsOpen = false;
        this.exportOpen = false;
        this.recordsPanel = false;
        this.status = `Deleted “${sop.title}” and its records`;
        this.render();
      } else if (action === "export-md") {
        downloadMarkdown(this.displayRun() || this.active());
        this.status = "Downloaded Markdown";
        this.exportOpen = false;
        this.settingsOpen = false;
        this.render();
      } else if (action === "export-pdf") {
        downloadPrintablePdf(this.displayRun() || this.active());
        this.status = "Opened print / PDF view";
        this.exportOpen = false;
        this.settingsOpen = false;
        this.render();
      } else if (action === "export-word") {
        downloadWordHtml(this.displayRun() || this.active());
        this.status = "Downloaded Word file";
        this.exportOpen = false;
        this.settingsOpen = false;
        this.render();
      } else if (action === "export-writespace") {
        saveToWriteSpace(this.displayRun() || this.active());
        this.status = "Saved to WriteSpace";
        this.exportOpen = false;
        this.settingsOpen = false;
        this.render();
      } else if (action === "export-dimdrive") {
        await saveToDimDrive(this.displayRun() || this.active());
        this.status = "Uploaded to dimDrive / SOPs";
        this.exportOpen = false;
        this.settingsOpen = false;
        this.render();
      } else if (action === "builder-close") {
        this.builderOpen = false;
        this.attachPicker = null;
        this.render();
      } else if (action === "set-kind") {
        if (!this.draft) return;
        const kind = normalizeKind(btn.getAttribute("data-kind"));
        this.draft.kind = kind;
        if (!this.sops.some((s) => s.id === this.draft.id)) {
          this.draft.title =
            kind === "sop"
              ? this.draft.title === "Dimad Checklist" || this.draft.title === "dimad Checklist"
                ? "dimad SOP"
                : this.draft.title
              : this.draft.title === "Dimad SOP" || this.draft.title === "dimad SOP"
                ? "dimad Checklist"
                : this.draft.title;
        }
        this.render();
      } else if (action === "builder-smart") {
        this.smartOn = !this.smartOn;
        this.render();
      } else if (action === "builder-parse") {
        const sections = parseSmartPaste(this.paste);
        if (this.draft) {
          this.draft = { ...this.draft, sections };
        }
        this.render();
      } else if (action === "builder-add-section") {
        if (!this.draft) return;
        const kind = normalizeKind(this.draft.kind);
        this.draft.sections.push({
          id: newId("sec"),
          title: kind === "sop" ? `Step group ${this.draft.sections.length + 1}` : `Section ${this.draft.sections.length + 1}`,
          order: this.draft.sections.length,
          items: []
        });
        this.render();
      } else if (action === "builder-remove-section") {
        this.draft.sections = this.draft.sections
          .filter((s) => s.id !== sectionId)
          .map((s, order) => ({ ...s, order }));
        this.render();
      } else if (action === "builder-add-item") {
        const section = this.draft.sections.find((s) => s.id === sectionId);
        if (!section) return;
        section.items.push({ id: newId("item"), label: "", completedToday: false, attachments: [] });
        this.render();
      } else if (action === "builder-remove-item") {
        const section = this.draft.sections.find((s) => s.id === sectionId);
        if (!section) return;
        section.items = section.items.filter((i) => i.id !== itemId);
        if (this.openNotes) delete this.openNotes[itemId];
        this.render();
      } else if (action === "builder-show-note") {
        this.openNotes = this.openNotes || {};
        this.openNotes[itemId] = true;
        this.render();
      } else if (action === "attach-open") {
        const mode = btn.getAttribute("data-attach-mode");
        this.attachPicker = { sectionId, itemId, mode };
        this.attachUrlDraft = "";
        if (mode === "upload") {
          const input = document.getElementById("sop-attach-file-input");
          if (input) input.click();
          return;
        }
        this.render();
      } else if (action === "attach-close") {
        this.attachPicker = null;
        this.render();
      } else if (action === "attach-add-url") {
        const { item } = this.findDraftItem(sectionId, itemId);
        if (!item) return;
        const url = String(this.attachUrlDraft || "").trim();
        if (!isValidHttps(url)) {
          this.error = "Enter a valid https:// link.";
          this.render();
          return;
        }
        item.attachments = ensureAttachments(item);
        item.attachments.push({ id: newId("att"), type: "url", label: url, url });
        item.url = item.url || url;
        this.attachPicker = null;
        this.error = "";
        this.render();
      } else if (action === "attach-pick-drive") {
        const { item } = this.findDraftItem(sectionId, itemId);
        if (!item) return;
        const fileId = btn.getAttribute("data-drive-id");
        const file = listDimDrivePickerFiles().find((row) => row.id === fileId);
        if (!file) return;
        item.attachments = ensureAttachments(item);
        item.attachments.push({
          id: newId("att"),
          type: "dimdrive",
          label: file.name,
          url: file.downloadURL || undefined,
          driveFileId: file.id,
          driveType: file.type,
          contentType: file.contentType
        });
        this.attachPicker = null;
        this.render();
      } else if (action === "attach-pick-sop") {
        const { item } = this.findDraftItem(sectionId, itemId);
        if (!item) return;
        const linkedId = btn.getAttribute("data-link-sop-id");
        const linked = this.sops.find((row) => row.id === linkedId);
        if (!linked) return;
        item.attachments = ensureAttachments(item);
        item.attachments.push({
          id: newId("att"),
          type: "sop",
          label: linked.title,
          sopId: linked.id,
          driveType: normalizeKind(linked.kind)
        });
        this.attachPicker = null;
        this.render();
      } else if (action === "attach-remove") {
        const { item } = this.findDraftItem(sectionId, itemId);
        if (!item) return;
        const attId = btn.getAttribute("data-att-id");
        item.attachments = ensureAttachments(item).filter((att) => att.id !== attId);
        if (item.url && !item.attachments.some((att) => att.url === item.url)) {
          item.url = undefined;
        }
        this.render();
      } else if (action === "builder-save") {
        await this.commitBuilder();
      }
    } catch (err) {
      this.status = "";
      this.error = err?.message || "Action failed";
      this.render();
    }
  },

  onChange(event) {
    const el = event.target;
    if (!el?.dataset) return;
    if (el.dataset.draftField === "title" && this.draft) this.draft.title = el.value;
    if (el.dataset.draftField === "attachUrl") this.attachUrlDraft = el.value;
    if (el.dataset.draftField === "cadence" && this.draft) {
      this.draft.cadence = normalizeCadence(el.value);
      this.draft.placement = ensurePlacement(this.draft.placement);
      this.render();
      return;
    }
    if (el.dataset.placementField && this.draft) {
      this.draft.placement = ensurePlacement(this.draft.placement);
      const field = el.dataset.placementField;
      if (field === "addToCalendar" || field === "addToTaskManager") {
        this.draft.placement[field] = !!el.checked;
        this.render();
        return;
      }
      this.draft.placement[field] = el.value;
      return;
    }
    if (el.dataset.sectionTitle && this.draft) {
      const section = this.draft.sections.find((s) => s.id === el.dataset.sectionTitle);
      if (section) section.title = el.value;
    }
    if (el.dataset.itemField && this.draft) {
      const section = this.draft.sections.find((s) => s.id === el.dataset.sectionId);
      const item = section?.items?.find((i) => i.id === el.dataset.itemId);
      if (!item) return;
      const field = el.dataset.itemField;
      const value = el.value.trim();
      if (field === "timeMode") {
        if (!value) item.timeOfDay = undefined;
        else if (isNamedPeriod(value)) item.timeOfDay = value;
        else if (value === CUSTOM_TIME) {
          const parts = parseCustomTime(isNamedPeriod(item.timeOfDay) ? "" : item.timeOfDay);
          item.timeOfDay = formatCustomTime(parts.hour12, parts.minute, parts.ampm);
        }
        this.render();
        return;
      }
      if (field === "customHour" || field === "customMinute" || field === "customAmPm") {
        const parts = parseCustomTime(item.timeOfDay);
        if (field === "customHour") parts.hour12 = el.value;
        if (field === "customMinute") parts.minute = el.value;
        if (field === "customAmPm") parts.ampm = el.value;
        item.timeOfDay = formatCustomTime(parts.hour12, parts.minute, parts.ampm);
        return;
      }
      if (field === "label") item.label = el.value;
      if (field === "url") item.url = value || undefined;
      if (field === "note") item.note = value || undefined;
    }
  },

  onInput(event) {
    const el = event.target;
    if (el?.dataset?.draftField === "paste") this.paste = el.value;
    if (el?.dataset?.draftField === "attachUrl") this.attachUrlDraft = el.value;
    if (el?.dataset?.draftField === "title" && this.draft) this.draft.title = el.value;
    if (el?.dataset?.placementField && this.draft) {
      this.draft.placement = ensurePlacement(this.draft.placement);
      const field = el.dataset.placementField;
      if (field !== "addToCalendar" && field !== "addToTaskManager") {
        this.draft.placement[field] = el.value;
      }
    }
    if (el?.dataset?.sectionTitle && this.draft) {
      const section = this.draft.sections.find((s) => s.id === el.dataset.sectionTitle);
      if (section) section.title = el.value;
    }
    if (el?.dataset?.itemField && this.draft) {
      const section = this.draft.sections.find((s) => s.id === el.dataset.sectionId);
      const item = section?.items?.find((i) => i.id === el.dataset.itemId);
      if (!item) return;
      const field = el.dataset.itemField;
      if (field === "label") item.label = el.value;
      if (field === "url") item.url = el.value.trim() || undefined;
      if (field === "note") item.note = el.value.trim() || undefined;
    }
  },

  openBuilder(sop) {
    this.draft = sop
      ? stripUndefined(JSON.parse(JSON.stringify(sop)))
      : emptySop();
    this.draft.kind = normalizeKind(this.draft.kind);
    this.draft.cadence = normalizeCadence(this.draft.cadence);
    this.draft.placement = ensurePlacement(this.draft.placement);
    this.draft.sections = (this.draft.sections || []).map((section) => ({
      ...section,
      items: (section.items || []).map((item) => {
        const note = displayNote(item.note);
        return {
          ...item,
          note: note || undefined,
          attachments: ensureAttachments(item)
        };
      })
    }));
    this.smartOn = false;
    this.paste = "";
    this.attachPicker = null;
    this.openNotes = {};
    this.builderOpen = true;
    this.error = "";
    this.render();
  },

  async commitBuilder() {
    if (!this.draft) return;
    const title = String(this.draft.title || "").trim();
    if (!title) {
      this.error = "SOP title is required.";
      this.render();
      return;
    }
    const placement = ensurePlacement(this.draft.placement);
    const cadence = normalizeCadence(this.draft.cadence);
    if ((placement.addToCalendar || placement.addToTaskManager) && !/^\d{4}-\d{2}-\d{2}$/.test(placement.startDate || "")) {
      this.error = "Pick a start / schedule date for Calendar or Task Manager.";
      this.render();
      return;
    }

    const sections = (this.draft.sections || [])
      .map((section, order) => ({
        ...section,
        title: String(section.title || "").trim() || `Section ${order + 1}`,
        order,
        items: (section.items || [])
          .map((item) => {
            const attachments = ensureAttachments(item)
              .map((att) =>
                stripUndefined({
                  ...att,
                  label: String(att.label || "").trim() || "Attachment",
                  url: att.url && isValidHttps(att.url) ? att.url : att.url || undefined
                })
              )
              .filter((att) => att.type === "sop" || att.url || att.driveFileId || att.sopId);
            const primaryUrl = attachments.find((att) => att.type === "url" && att.url)?.url;
            return {
              ...item,
              label: String(item.label || "").trim(),
              url: primaryUrl || (item.url && isValidHttps(item.url) ? item.url : undefined),
              note: displayNote(item.note) || undefined,
              timeOfDay: item.timeOfDay ? String(item.timeOfDay).trim() : undefined,
              attachments
            };
          })
          .filter((item) => item.label)
      }))
      .filter((section) => section.items.length);

    for (const section of sections) {
      for (const item of section.items) {
        for (const att of item.attachments || []) {
          if (att.type === "url" && att.url && !isValidHttps(att.url)) {
            this.error = `Invalid https link on “${item.label}”.`;
            this.render();
            return;
          }
        }
      }
    }

    if (!sections.length) {
      this.error = `Add at least one section with ${normalizeKind(this.draft.kind) === "sop" ? "steps" : "checklist items"}.`;
      this.render();
      return;
    }

    const cleaned = stripUndefined({
      ...this.draft,
      title,
      kind: normalizeKind(this.draft.kind),
      cadence,
      placement,
      sections,
      updatedAt: new Date().toISOString()
    });

    const saved = await saveSop(cleaned);
    const placed = applySopPlacements(saved);
    const idx = this.sops.findIndex((row) => row.id === saved.id);
    const wasExisting = idx >= 0;
    if (wasExisting) this.sops[idx] = saved;
    else this.sops.unshift(saved);
    this.builderOpen = false;
    this.error = "";
    // After create → list; after edit while running → stay on runner with updated template
    if (wasExisting && this.view === "runner" && this.activeId === saved.id) {
      this.activeId = saved.id;
    } else {
      this.view = "list";
      this.activeId = null;
      this.activeDate = null;
      this.records = [];
    }
    const bits = [`${kindLabel(saved.kind)} saved`];
    if (placed.calCount) bits.push(`${placed.calCount} calendar event${placed.calCount === 1 ? "" : "s"}`);
    if (placed.taskCount) bits.push(`${placed.taskCount} task${placed.taskCount === 1 ? "" : "s"}`);
    this.status = bits.join(" · ");
    this.render();
  },

  render() {
    if (!this.root) return;
    const run = this.view === "runner" ? this.displayRun() : null;
    const signedIn = !!uid();
    const prevScroll = this.builderOpen
      ? this.root.querySelector("[data-sop-builder-scroll]")?.scrollTop || 0
      : 0;

    this.root.innerHTML = `
      <div class="space-y-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div class="text-[10px] font-bold tracking-[0.18em] uppercase text-amber-500/90">Daily Checklists &amp; SOPs</div>
            <p class="text-[11px] text-slate-400 mt-1 max-w-xl">${
              this.view === "runner"
                ? "Check items off to autosave today’s record. Use settings for records, edit, export, and delete."
                : `Create or import checklists and SOP's to help keep daily operations running smooth.${signedIn ? "" : " Sign in to sync across devices."}`
            }</p>
          </div>
          <button type="button" data-sop-action="create" class="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] px-3 py-2 rounded-lg">+ Create New</button>
        </div>
        ${this.error ? `<p class="text-[11px] text-rose-400">${escapeHtml(this.error)}</p>` : ""}
        ${this.status ? `<p class="text-[11px] text-emerald-400">${escapeHtml(this.status)}</p>` : ""}
        ${this.loading ? `<p class="text-[11px] text-slate-500">Loading checklists…</p>` : ""}
        ${!this.loading && this.view === "list" && !this.sops.length ? this.emptyState() : ""}
        ${!this.loading && this.view === "list" && this.sops.length ? this.listHtml() : ""}
        ${!this.loading && this.view === "runner" && run ? this.runnerHtml(run) : ""}
        ${this.deleteConfirm ? this.deleteConfirmHtml(this.deleteConfirm) : ""}
        ${this.builderOpen ? this.builderHtml() : ""}
      </div>
    `;

    if (this.builderOpen && prevScroll > 0) {
      const scroller = this.root.querySelector("[data-sop-builder-scroll]");
      if (scroller) scroller.scrollTop = prevScroll;
    }
  },

  emptyState() {
    return `<div class="rounded-2xl ring-1 ring-dashed ring-white/[0.1] bg-white/[0.02] p-8 text-center space-y-3">
      <p class="text-sm text-slate-300 font-semibold">No checklists yet</p>
      <p class="text-[11px] text-slate-500">Create a checklist or SOP, then open it to track today’s run.</p>
      <button type="button" data-sop-action="create" class="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] px-3 py-2 rounded-lg">+ Create New</button>
    </div>`;
  },

  listHtml() {
    const today = localDateKey();
    const rows = this.sops
      .map((sop) => {
        const total = countItems(sop);
        const todayRecord = (readLocalLogs()[sop.id] || {})[today];
        const progress = todayRecord
          ? `${todayRecord.completedCount || 0}/${todayRecord.totalCount || total}`
          : `0/${total}`;
        const recordCount = Object.keys(readLocalLogs()[sop.id] || {}).length;
        return `<button type="button" data-sop-action="open" data-sop-id="${escapeHtml(sop.id)}" class="w-full text-left group px-4 py-3.5 rounded-xl hover:bg-white/[0.03] transition-colors flex items-center gap-3">
          <span class="w-1.5 h-1.5 rounded-full bg-amber-400/90 shadow-[0_0_8px_rgba(251,191,36,0.35)] shrink-0"></span>
          <div class="min-w-0 flex-1">
            <div class="text-[13px] font-semibold text-slate-100 group-hover:text-white truncate">${escapeHtml(sop.title)}</div>
            <div class="text-[10px] text-slate-500 mt-0.5">${escapeHtml(kindLabel(sop.kind))} · ${escapeHtml(cadenceLabel(sop.cadence))} · Today ${progress}${recordCount ? ` · ${recordCount} record${recordCount === 1 ? "" : "s"}` : ""}</div>
          </div>
          <i class="fa-solid fa-chevron-right text-[9px] text-slate-600 group-hover:text-amber-400/80 transition"></i>
        </button>`;
      })
      .join("");

    return `<div class="rounded-2xl bg-gradient-to-b from-white/[0.035] to-transparent ring-1 ring-white/[0.06] p-2 sm:p-3 space-y-0.5">
      ${rows}
    </div>`;
  },

  deleteConfirmHtml(sop) {
    return `<div class="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]">
      <div class="w-full max-w-sm rounded-2xl bg-[#121821] ring-1 ring-white/[0.08] shadow-2xl shadow-black/50 p-5 space-y-3">
        <div class="text-[15px] font-semibold text-slate-50 tracking-tight">Delete “${escapeHtml(sop.title)}”?</div>
        <p class="text-[11px] text-slate-400 leading-relaxed">This permanently deletes the ${escapeHtml(kindLabel(sop.kind).toLowerCase())} and <span class="text-slate-200">all of its dated records</span>. This can’t be undone.</p>
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" data-sop-action="delete-cancel" class="text-[10px] font-semibold px-3 py-2 rounded-full text-slate-300 hover:bg-white/[0.05]">Cancel</button>
          <button type="button" data-sop-action="delete-confirm" class="text-[10px] font-bold px-3.5 py-2 rounded-full bg-rose-500/90 hover:bg-rose-500 text-white">Delete everything</button>
        </div>
      </div>
    </div>`;
  },

  settingsMenuHtml(template) {
    return `<div class="absolute right-0 top-9 z-30 w-44 rounded-xl ring-1 ring-white/10 bg-[#121821] shadow-2xl shadow-black/40 p-1 space-y-0.5">
      <button type="button" data-sop-action="records-open" class="w-full text-left text-[10px] font-semibold px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-slate-200">Records</button>
      <button type="button" data-sop-action="edit" class="w-full text-left text-[10px] font-semibold px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-slate-200">Edit</button>
      <div class="relative group/export">
        <button type="button" class="w-full text-left text-[10px] font-semibold px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-amber-400 flex items-center justify-between gap-2 pointer-events-none">
          <span>Export</span>
          <i class="fa-solid fa-chevron-left text-[8px] opacity-70"></i>
        </button>
        <div class="pointer-events-none invisible opacity-0 group-hover/export:pointer-events-auto group-hover/export:visible group-hover/export:opacity-100 absolute right-full top-0 pr-1.5 transition-opacity duration-150 z-40">
          <div class="w-48 rounded-xl ring-1 ring-white/10 bg-[#121821] shadow-2xl shadow-black/40 p-1 space-y-0.5">
            <button type="button" data-sop-action="export-pdf" class="w-full text-left text-[10px] px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-slate-200">Download PDF (print)</button>
            <button type="button" data-sop-action="export-word" class="w-full text-left text-[10px] px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-slate-200">Download Word</button>
            <button type="button" data-sop-action="export-md" class="w-full text-left text-[10px] px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-slate-200">Download Markdown</button>
            <button type="button" data-sop-action="export-writespace" class="w-full text-left text-[10px] px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-slate-200">Save to WriteSpace</button>
            <button type="button" data-sop-action="export-dimdrive" class="w-full text-left text-[10px] px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-slate-200">Save to dimDrive</button>
          </div>
        </div>
      </div>
      <button type="button" data-sop-action="delete" data-sop-id="${escapeHtml(template.id)}" class="w-full text-left text-[10px] font-semibold px-2.5 py-1.5 rounded-lg hover:bg-rose-500/10 text-rose-400/90">Delete</button>
    </div>`;
  },

  recordsOverlayHtml(template) {
    const today = localDateKey();
    const activeDate = this.activeDate || today;
    const todayRecord = (this.records || []).find((row) => row.date === today);
    const past = (this.records || []).filter((row) => row.date !== today);
    const rows = past
      .map((row) => {
        const on = row.date === activeDate;
        const label = brandTitle(row.title || formatRecordTitle(row.date, template.title));
        return `<button type="button" data-sop-action="open-record" data-date="${escapeHtml(row.date)}" class="w-full text-left group px-3.5 py-3 rounded-xl hover:bg-white/[0.04] transition ${on ? "bg-amber-500/10 ring-1 ring-amber-500/25" : ""}">
          <div class="text-[12px] font-semibold ${on ? "text-amber-300" : "text-slate-100"} truncate">${escapeHtml(label)}</div>
          <div class="text-[10px] text-slate-500 mt-0.5">${row.completedCount || 0}/${row.totalCount || 0} complete</div>
        </button>`;
      })
      .join("");

    return `<div class="absolute inset-0 z-20 rounded-2xl bg-[#0f141c]/95 backdrop-blur-sm ring-1 ring-white/[0.08] p-4 sm:p-5 flex flex-col">
      <div class="flex items-center justify-between gap-2 mb-3">
        <button type="button" data-sop-action="records-close" class="text-[10px] font-semibold px-2.5 py-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/[0.05] transition"><i class="fa-solid fa-arrow-left text-[9px] mr-1"></i>Back to checklist</button>
        <div class="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Records</div>
      </div>
      <div class="space-y-1 overflow-y-auto flex-1 min-h-0">
        <button type="button" data-sop-action="open-record" data-date="${escapeHtml(today)}" class="w-full text-left group px-3.5 py-3 rounded-xl hover:bg-white/[0.04] transition ${activeDate === today ? "bg-amber-500/10 ring-1 ring-amber-500/25" : ""}">
          <div class="text-[12px] font-semibold ${activeDate === today ? "text-amber-300" : "text-slate-100"} truncate">${escapeHtml(brandTitle(todayRecord?.title || formatRecordTitle(today, template.title)))}</div>
          <div class="text-[10px] text-slate-500 mt-0.5">${todayRecord ? `${todayRecord.completedCount || 0}/${todayRecord.totalCount || 0} · today` : "Today · blank until first check"}</div>
        </button>
        ${rows ? `<div class="h-px bg-white/[0.06] my-2"></div>${rows}` : `<p class="px-3.5 py-4 text-[11px] text-slate-500">No earlier records yet.</p>`}
      </div>
    </div>`;
  },

  runnerHtml(sop) {
    const template = this.active() || sop;
    const total = countItems(sop);
    const done = countDone(sop);
    const isSopKind = normalizeKind(template.kind) === "sop";
    const dateKey = this.activeDate || localDateKey();
    const today = localDateKey();
    const record = this.activeRecord();
    const viewingPast = dateKey !== today;
    const heading =
      dateKey === today && !record
        ? template.title
        : brandTitle(record?.title || formatRecordTitle(dateKey, template.title));

    const sections = sortedSections(sop)
      .map((section, sectionIndex) => {
        const urls = sectionUrls(section);
        const items = section.items
          .map((item, index) => {
            const note = displayNote(item.note);
            const doneItem = !!item.completedToday;
            const attachments = ensureAttachments(item)
              .map((att) => {
                const icon =
                  att.type === "sop"
                    ? "fa-list-check"
                    : att.driveType === "writespace"
                      ? "fa-feather"
                      : att.driveType === "pdf" || /\.pdf$/i.test(att.label || "")
                        ? "fa-file-pdf"
                        : "fa-link";
                return `<button type="button" data-sop-action="open-attachment" data-sop-id="${escapeHtml(template.id)}" data-item-id="${escapeHtml(item.id)}" data-att-id="${escapeHtml(att.id)}" title="${escapeHtml(att.label || att.url || "Open")}" class="inline-flex items-center gap-1 max-w-[9.5rem] text-[9px] font-medium px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300/90 hover:bg-sky-500/20 hover:text-sky-200 transition"><i class="fa-solid ${icon} text-[8px] opacity-80 shrink-0"></i><span class="truncate">${escapeHtml(linkPillLabel(att))}</span></button>`;
              })
              .join("");

            const hasMeta = !!(note || attachments);
            return `<div class="group px-2.5 py-2 rounded-xl transition-colors hover:bg-white/[0.03]">
              <div class="flex items-center gap-2.5">
                ${item.timeOfDay ? `<span class="text-[9px] font-medium px-2 py-0.5 rounded-full bg-white/[0.04] text-slate-400 shrink-0 w-[4.75rem] text-center">${escapeHtml(item.timeOfDay)}</span>` : `<span class="w-[4.75rem] shrink-0"></span>`}
                <div class="min-w-0 flex-1 flex items-baseline gap-2">
                  ${isSopKind ? `<span class="text-[9px] font-semibold text-amber-500/70 shrink-0">${index + 1}.</span>` : ""}
                  <span class="text-[12px] leading-snug transition-colors duration-200 ${doneItem ? "line-through text-slate-500/80" : "text-slate-100"}">${escapeHtml(item.label)}</span>
                </div>
                <button type="button" data-sop-action="toggle" data-sop-id="${escapeHtml(template.id)}" data-item-id="${escapeHtml(item.id)}" aria-label="Toggle ${escapeHtml(item.label)}" class="w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 transition-all duration-200 ${doneItem ? "bg-amber-500 border border-amber-400 text-slate-950 shadow-[0_0_0_3px_rgba(245,158,11,0.15)]" : "border border-slate-600/80 bg-transparent text-transparent group-hover:border-amber-500/50"}">${doneItem ? '<i class="fa-solid fa-check text-[9px]"></i>' : ""}</button>
              </div>
              ${hasMeta ? `<div class="mt-1.5 ml-[5.4rem] flex flex-wrap items-center gap-1.5">${attachments}${note ? `<span class="text-[10px] text-slate-500">${escapeHtml(note)}</span>` : ""}</div>` : ""}
            </div>`;
          })
          .join("");

        return `<section class="${sectionIndex > 0 ? "pt-4 mt-1 border-t border-white/[0.06]" : ""}">
          <div class="flex items-center justify-between gap-2 px-2.5 mb-1.5">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-400/90 shadow-[0_0_8px_rgba(251,191,36,0.35)] shrink-0"></span>
              <h3 class="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 truncate">${escapeHtml(section.title)}</h3>
            </div>
            ${urls.length > 1 ? `<button type="button" data-sop-action="open-section-links" data-section-id="${escapeHtml(section.id)}" class="text-[9px] font-semibold px-2 py-1 rounded-full text-amber-400/90 hover:text-amber-300 hover:bg-amber-500/10 transition">Open All Section Links</button>` : ""}
          </div>
          <div class="space-y-0.5">${items || `<p class="text-[10px] text-slate-500 px-2.5 py-2">No ${isSopKind ? "steps" : "items"}</p>`}</div>
        </section>`;
      })
      .join("");

    return `<div class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        ${
          viewingPast
            ? `<button type="button" data-sop-action="back-current" class="text-[10px] font-semibold px-2.5 py-1.5 rounded-full text-amber-400/90 hover:text-amber-300 hover:bg-amber-500/10 transition"><i class="fa-solid fa-arrow-left text-[9px] mr-1"></i>Back to current</button>`
            : `<button type="button" data-sop-action="back-list" class="text-[10px] font-semibold px-2.5 py-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.05] transition"><i class="fa-solid fa-arrow-left text-[9px] mr-1"></i>All checklists</button>`
        }
      </div>
      <div class="relative rounded-2xl bg-gradient-to-b from-white/[0.035] to-transparent ring-1 ring-white/[0.06] p-4 sm:p-5 space-y-4 min-h-[280px]">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0 pr-2">
            <div class="text-[15px] font-semibold text-slate-50 tracking-tight">${escapeHtml(heading)}</div>
            <div class="text-[10px] text-slate-500 mt-1">${escapeHtml(kindLabel(template.kind))} · ${escapeHtml(cadenceLabel(template.cadence))} · ${done}/${total}${viewingPast ? " · past record" : record ? " · autosaved" : ""}</div>
          </div>
          <div class="relative shrink-0">
            <button type="button" data-sop-action="settings-toggle" aria-label="Settings" class="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.05] transition ${this.settingsOpen ? "bg-white/[0.06] text-amber-300" : ""}"><i class="fa-solid fa-gear text-[12px]"></i></button>
            ${this.settingsOpen ? this.settingsMenuHtml(template) : ""}
          </div>
        </div>
        <div class="space-y-1">${sections}</div>
        ${this.recordsPanel ? this.recordsOverlayHtml(template) : ""}
      </div>
    </div>`;
  },

  placementHtml(draft) {
    const placement = ensurePlacement(draft.placement);
    const cadence = normalizeCadence(draft.cadence);
    const showDetails = placement.addToCalendar || placement.addToTaskManager;

    const weekdayOpts = WEEKDAYS.map(
      (day) =>
        `<option value="${day.value}" ${String(placement.weekday) === day.value ? "selected" : ""}>${day.label}</option>`
    ).join("");
    const dayOpts = Array.from({ length: 28 }, (_, i) => {
      const day = String(i + 1);
      return `<option value="${day}" ${String(placement.dayOfMonth) === day ? "selected" : ""}>${day}</option>`;
    }).join("");
    const monthOpts = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December"
    ]
      .map((label, i) => {
        const value = String(i + 1);
        return `<option value="${value}" ${String(placement.month) === value ? "selected" : ""}>${label}</option>`;
      })
      .join("");
    const yearDayOpts = Array.from({ length: 28 }, (_, i) => {
      const day = String(i + 1);
      return `<option value="${day}" ${String(placement.yearDay) === day ? "selected" : ""}>${day}</option>`;
    }).join("");
    const hourOpts = Array.from({ length: 12 }, (_, i) => {
      const h = String(i + 1);
      return `<option value="${h}" ${String(placement.eventHour) === h ? "selected" : ""}>${h}</option>`;
    }).join("");
    const minuteOpts = Array.from({ length: 12 }, (_, i) => {
      const m = String(i * 5).padStart(2, "0");
      return `<option value="${m}" ${String(placement.eventMinute).padStart(2, "0") === m ? "selected" : ""}>${m}</option>`;
    }).join("");

    let scheduleFields = "";
    if (showDetails) {
      const dateLabel =
        cadence === "daily"
          ? "Starts on"
          : cadence === "on-demand"
            ? "Date"
            : "First occurrence / start date";
      const field =
        "w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-2.5 py-1.5 text-[11px] text-slate-100 focus:outline-none focus:ring-amber-500/35";
      scheduleFields = `<div class="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
        <label class="text-[10px] text-slate-400 space-y-1">
          <span>${dateLabel}</span>
          <input type="date" data-placement-field="startDate" value="${escapeHtml(placement.startDate || "")}" class="${field}" />
        </label>
        ${
          cadence === "weekly"
            ? `<label class="text-[10px] text-slate-400 space-y-1">
          <span>Weekday</span>
          <select data-placement-field="weekday" class="${field}">${weekdayOpts}</select>
        </label>`
            : ""
        }
        ${
          cadence === "monthly"
            ? `<label class="text-[10px] text-slate-400 space-y-1">
          <span>Day of month</span>
          <select data-placement-field="dayOfMonth" class="${field}">${dayOpts}</select>
        </label>`
            : ""
        }
        ${
          cadence === "yearly"
            ? `<div class="grid grid-cols-2 gap-2">
          <label class="text-[10px] text-slate-400 space-y-1">
            <span>Month</span>
            <select data-placement-field="month" class="${field}">${monthOpts}</select>
          </label>
          <label class="text-[10px] text-slate-400 space-y-1">
            <span>Day</span>
            <select data-placement-field="yearDay" class="${field}">${yearDayOpts}</select>
          </label>
        </div>`
            : ""
        }
      </div>`;

      if (placement.addToCalendar) {
        const soft =
          "bg-white/[0.03] ring-1 ring-white/[0.08] rounded-full px-2 py-1 text-[10px] text-slate-200";
        scheduleFields += `<div class="flex flex-wrap items-center gap-2 pt-1">
          <span class="text-[10px] text-slate-400">Calendar time</span>
          <select data-placement-field="eventHour" class="${soft}">${hourOpts}</select>
          <span class="text-slate-500 text-[10px]">:</span>
          <select data-placement-field="eventMinute" class="${soft}">${minuteOpts}</select>
          <select data-placement-field="eventAmPm" class="${soft}">
            <option value="AM" ${placement.eventAmPm === "AM" ? "selected" : ""}>AM</option>
            <option value="PM" ${placement.eventAmPm === "PM" ? "selected" : ""}>PM</option>
          </select>
          <span class="text-[9px] text-slate-500">${
            cadence === "daily"
              ? "Creates 30 recurring daily events"
              : cadence === "weekly"
                ? "Creates 12 weekly events"
                : cadence === "monthly"
                  ? "Creates 12 monthly events"
                  : cadence === "yearly"
                    ? "Creates 5 yearly events"
                    : "Creates one calendar event"
          }</span>
        </div>`;
      }

      if (placement.addToTaskManager) {
        scheduleFields += `<p class="text-[9px] text-slate-500 pt-1">${
          cadence === "daily"
            ? "Adds today’s Task Manager item (recurring daily SOP)."
            : "Adds a Task Manager item on the scheduled date."
        }</p>`;
      }
    }

    return `<div class="space-y-2 px-0.5">
      <div class="flex items-center gap-2">
        <span class="w-1.5 h-1.5 rounded-full bg-amber-400/90 shadow-[0_0_8px_rgba(251,191,36,0.35)]"></span>
        <div class="text-[10px] font-bold tracking-[0.14em] text-slate-400">Add to <span class="dimad-brand">dimad</span></div>
      </div>
      <div class="flex flex-wrap gap-4 pl-3.5">
        <label class="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer select-none">
          <input type="checkbox" data-placement-field="addToCalendar" ${placement.addToCalendar ? "checked" : ""} class="peer sr-only" />
          <span class="w-[15px] h-[15px] rounded-full border border-slate-600/80 peer-checked:bg-amber-500 peer-checked:border-amber-400 peer-checked:shadow-[0_0_0_3px_rgba(245,158,11,0.15)] flex items-center justify-center text-transparent peer-checked:text-slate-950 shrink-0"><i class="fa-solid fa-check text-[8px]"></i></span>
          <span class="dimad-brand">dimad</span> Calendar
        </label>
        <label class="flex items-center gap-2 text-[11px] text-slate-200 cursor-pointer select-none">
          <input type="checkbox" data-placement-field="addToTaskManager" ${placement.addToTaskManager ? "checked" : ""} class="peer sr-only" />
          <span class="w-[15px] h-[15px] rounded-full border border-slate-600/80 peer-checked:bg-amber-500 peer-checked:border-amber-400 peer-checked:shadow-[0_0_0_3px_rgba(245,158,11,0.15)] flex items-center justify-center text-transparent peer-checked:text-slate-950 shrink-0"><i class="fa-solid fa-check text-[8px]"></i></span>
          Task Manager
        </label>
      </div>
      ${
        showDetails
          ? `<div class="pl-3.5 space-y-2">${scheduleFields}</div>`
          : `<p class="text-[10px] text-slate-500 pl-3.5">Add schedule reminders in your calendar or task manager.</p>`
      }
    </div>`;
  },

  attachPickerHtml() {
    const picker = this.attachPicker;
    if (!picker || !this.draft) return "";
    const { sectionId, itemId, mode } = picker;
    if (mode === "url") {
      return `<div class="rounded-xl bg-amber-500/5 ring-1 ring-amber-500/25 p-2.5 space-y-2">
        <div class="text-[10px] font-semibold text-amber-300">Attach link</div>
        <input data-draft-field="attachUrl" value="${escapeHtml(this.attachUrlDraft || "")}" placeholder="https://…" class="w-full bg-white/[0.03] ring-1 ring-white/[0.08] rounded-xl px-2.5 py-1.5 text-[11px] text-slate-100 focus:outline-none focus:ring-amber-500/35" />
        <div class="flex justify-end gap-2">
          <button type="button" data-sop-action="attach-close" class="text-[10px] font-semibold px-2.5 py-1 rounded-full text-slate-300 hover:bg-white/[0.05]">Cancel</button>
          <button type="button" data-sop-action="attach-add-url" data-section-id="${escapeHtml(sectionId)}" data-item-id="${escapeHtml(itemId)}" class="text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-500 text-slate-950">Add link</button>
        </div>
      </div>`;
    }
    if (mode === "dimdrive") {
      const files = listDimDrivePickerFiles();
      const rows = files.length
        ? files
            .slice(0, 40)
            .map(
              (file) =>
                `<button type="button" data-sop-action="attach-pick-drive" data-section-id="${escapeHtml(sectionId)}" data-item-id="${escapeHtml(itemId)}" data-drive-id="${escapeHtml(file.id)}" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/[0.04] text-[10px] text-slate-200 flex items-center justify-between gap-2"><span class="truncate">${escapeHtml(file.name)}</span><span class="text-slate-500 shrink-0">${escapeHtml(file.type)}</span></button>`
            )
            .join("")
        : `<p class="text-[10px] text-slate-500 px-2 py-1">No dimDrive files found on this device.</p>`;
      return `<div class="rounded-xl bg-amber-500/5 ring-1 ring-amber-500/25 p-2.5 space-y-2 max-h-48 overflow-y-auto">
        <div class="flex items-center justify-between"><div class="text-[10px] font-semibold text-amber-300">Select from dimDrive</div><button type="button" data-sop-action="attach-close" class="text-[10px] text-slate-400 hover:text-white">Close</button></div>
        ${rows}
      </div>`;
    }
    if (mode === "sop") {
      const others = this.sops.filter((row) => row.id !== this.draft.id);
      const rows = others.length
        ? others
            .map(
              (row) =>
                `<button type="button" data-sop-action="attach-pick-sop" data-section-id="${escapeHtml(sectionId)}" data-item-id="${escapeHtml(itemId)}" data-link-sop-id="${escapeHtml(row.id)}" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/[0.04] text-[10px] text-slate-200 flex items-center justify-between gap-2"><span class="truncate">${escapeHtml(row.title)}</span><span class="text-slate-500 shrink-0">${escapeHtml(kindLabel(row.kind))}</span></button>`
            )
            .join("")
        : `<p class="text-[10px] text-slate-500 px-2 py-1">Create another checklist/SOP first to link it here.</p>`;
      return `<div class="rounded-xl bg-amber-500/5 ring-1 ring-amber-500/25 p-2.5 space-y-2 max-h-48 overflow-y-auto">
        <div class="flex items-center justify-between"><div class="text-[10px] font-semibold text-amber-300">Link checklist / SOP</div><button type="button" data-sop-action="attach-close" class="text-[10px] text-slate-400 hover:text-white">Close</button></div>
        ${rows}
      </div>`;
    }
    return "";
  },

  builderHtml() {
    const draft = this.draft || emptySop();
    const kind = normalizeKind(draft.kind);
    const isSop = kind === "sop";
    const cadence = normalizeCadence(draft.cadence);
    const cadenceOpts = CADENCES.map(
      (c) =>
        `<option value="${c.value}" ${cadence === c.value ? "selected" : ""}>${c.label}</option>`
    ).join("");
    const itemNoun = isSop ? "Step" : "Item";
    const picker = this.attachPicker;
    const softField =
      "bg-white/[0.04] ring-1 ring-white/[0.08] rounded-xl px-2.5 py-1.5 text-[12px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-amber-500/35";
    const softSelect =
      "bg-[#151b24] ring-1 ring-white/[0.08] rounded-xl px-2.5 py-1.5 text-[12px] text-slate-100 focus:outline-none focus:ring-amber-500/35 [color-scheme:dark]";
    const softPill =
      "text-[9px] font-semibold px-2.5 py-1 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.05] transition";
    const openNotes = this.openNotes || {};

    const sections = (draft.sections || [])
      .map((section, sectionIndex) => {
        const items = (section.items || [])
          .map((item, index) => {
            const noteText = displayNote(item.note);
            const showNote = !!(noteText || openNotes[item.id]);
            const attachments = ensureAttachments(item)
              .map(
                (att) =>
                  `<span class="inline-flex items-center gap-1 max-w-full text-[9px] px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-300"><span class="truncate">${escapeHtml(att.label || att.url || "Attachment")}</span><button type="button" data-sop-action="attach-remove" data-section-id="${escapeHtml(section.id)}" data-item-id="${escapeHtml(item.id)}" data-att-id="${escapeHtml(att.id)}" class="text-rose-300/90 hover:text-rose-200">×</button></span>`
              )
              .join("");
            const showPicker =
              picker && picker.sectionId === section.id && picker.itemId === item.id
                ? this.attachPickerHtml()
                : "";
            return `<div class="group px-2 py-2 rounded-xl hover:bg-white/[0.03] transition-colors">
              <div class="flex items-center gap-2">
                ${timeControlHtml(section.id, item)}
                <input data-item-field="label" data-section-id="${escapeHtml(section.id)}" data-item-id="${escapeHtml(item.id)}" value="${escapeHtml(item.label || "")}" placeholder="${isSop ? `Step ${index + 1} — how to…` : "Checklist task"}" class="min-w-0 flex-1 ${softField}" />
                <button type="button" data-sop-action="builder-remove-item" data-section-id="${escapeHtml(section.id)}" data-item-id="${escapeHtml(item.id)}" class="text-[9px] font-semibold px-2 py-1 rounded-full text-rose-400/80 hover:text-rose-300 hover:bg-rose-500/10 opacity-70 group-hover:opacity-100 transition shrink-0">Remove</button>
              </div>
              <div class="mt-1.5 ml-0 sm:ml-[6.25rem] flex flex-wrap items-center gap-1.5">
                ${
                  showNote
                    ? `<input data-item-field="note" data-section-id="${escapeHtml(section.id)}" data-item-id="${escapeHtml(item.id)}" value="${escapeHtml(noteText)}" placeholder="Optional note" class="w-full sm:w-auto sm:min-w-[12rem] flex-1 ${softField} text-[11px] py-1" />`
                    : `<button type="button" data-sop-action="builder-show-note" data-section-id="${escapeHtml(section.id)}" data-item-id="${escapeHtml(item.id)}" class="${softPill}">+ Note</button>`
                }
                ${attachments}
                <button type="button" data-sop-action="attach-open" data-attach-mode="url" data-section-id="${escapeHtml(section.id)}" data-item-id="${escapeHtml(item.id)}" class="${softPill}">+ Link</button>
                <button type="button" data-sop-action="attach-open" data-attach-mode="dimdrive" data-section-id="${escapeHtml(section.id)}" data-item-id="${escapeHtml(item.id)}" class="${softPill}">+ dimDrive</button>
                <button type="button" data-sop-action="attach-open" data-attach-mode="upload" data-section-id="${escapeHtml(section.id)}" data-item-id="${escapeHtml(item.id)}" class="${softPill}">+ Upload</button>
                <button type="button" data-sop-action="attach-open" data-attach-mode="sop" data-section-id="${escapeHtml(section.id)}" data-item-id="${escapeHtml(item.id)}" class="${softPill}">+ Checklist/SOP</button>
              </div>
              ${showPicker}
            </div>`;
          })
          .join("");

        return `<section class="${sectionIndex > 0 ? "pt-4 mt-1 border-t border-white/[0.06]" : ""}">
          <div class="flex items-center gap-2 px-2.5 mb-1.5">
            <span class="w-1.5 h-1.5 rounded-full bg-amber-400/90 shadow-[0_0_8px_rgba(251,191,36,0.35)] shrink-0"></span>
            <input data-section-title="${escapeHtml(section.id)}" value="${escapeHtml(section.title || "")}" class="flex-1 min-w-0 bg-transparent text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 py-1 outline-none focus:text-amber-300" />
            <button type="button" data-sop-action="builder-add-item" data-section-id="${escapeHtml(section.id)}" class="text-[9px] font-semibold px-2.5 py-1 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.05]">+ ${itemNoun}</button>
            <button type="button" data-sop-action="builder-remove-section" data-section-id="${escapeHtml(section.id)}" class="text-[9px] font-semibold px-2.5 py-1 rounded-full text-rose-400/80 hover:bg-rose-500/10">Remove</button>
          </div>
          <div class="space-y-0.5">${items || `<p class="text-[10px] text-slate-500 px-2.5 py-2">No ${isSop ? "steps" : "items"} yet</p>`}</div>
        </section>`;
      })
      .join("");

    return `<div data-sop-builder-scroll class="fixed inset-0 z-[80] flex items-start justify-center p-4 bg-black/65 backdrop-blur-[2px] overflow-y-auto">
      <div class="w-full max-w-3xl my-6 rounded-2xl bg-gradient-to-b from-[#121821] to-[#0f141c] ring-1 ring-white/[0.08] shadow-2xl shadow-black/50 p-5 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <div class="text-[15px] font-semibold text-slate-50 tracking-tight">${this.draft?.createdAt && this.sops.some((s) => s.id === this.draft.id) ? "Edit Checklists & SOP's" : "Create Checklists & SOP's"}</div>
          <button type="button" data-sop-action="builder-close" class="w-8 h-8 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.05] transition"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-sop-action="set-kind" data-kind="checklist" class="text-[10px] font-semibold px-3 py-1.5 rounded-full transition ${!isSop ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/35" : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]"}">Checklist</button>
          <button type="button" data-sop-action="set-kind" data-kind="sop" class="text-[10px] font-semibold px-3 py-1.5 rounded-full transition ${isSop ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/35" : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]"}">SOP</button>
          <p class="text-[10px] text-slate-500 w-full mt-1">${isSop ? "Step-by-step guide for how to complete a process." : "Track completion of specific daily/ops tasks."}</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input data-draft-field="title" value="${escapeHtml(draft.title || "")}" placeholder="${isSop ? "SOP title" : "Checklist title"}" class="md:col-span-2 ${softField}" />
          <select data-draft-field="cadence" class="${softSelect}">${cadenceOpts}</select>
        </div>
        ${this.placementHtml(draft)}
        <div class="flex items-center justify-between gap-2">
          <button type="button" data-sop-action="builder-smart" class="text-[10px] font-semibold px-3 py-1.5 rounded-full transition ${this.smartOn ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/35" : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04]"}">Smart Paste / AI Generate</button>
          <button type="button" data-sop-action="builder-add-section" class="text-[10px] font-semibold px-3 py-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/[0.05]">+ Section</button>
        </div>
        ${
          this.smartOn
            ? `<div class="space-y-2">
          <textarea data-draft-field="paste" rows="5" placeholder="Paste bullets, section headers, times, and https links…" class="w-full ${softField} font-mono rounded-2xl">${escapeHtml(this.paste)}</textarea>
          <button type="button" data-sop-action="builder-parse" class="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] px-3 py-1.5 rounded-full">Generate structure</button>
        </div>`
            : ""
        }
        <div class="space-y-1">${sections}</div>
        ${this.error ? `<p class="text-[11px] text-rose-400">${escapeHtml(this.error)}</p>` : ""}
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" data-sop-action="builder-close" class="text-[10px] font-semibold px-3 py-2 rounded-full text-slate-300 hover:bg-white/[0.05]">Cancel</button>
          <button type="button" data-sop-action="builder-save" class="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] px-3.5 py-2 rounded-full">Save ${isSop ? "SOP" : "Checklist"}</button>
        </div>
      </div>
    </div>`;
  }
};

const SOP_QUICK = {
  sops: [],
  activeId: null,
  activeDate: null,
  /** browse = template list, records = last 5 + New, run = checklist items */
  panel: "browse",
  records: [],
  loading: false,
  error: "",
  status: "",
  toggleChain: Promise.resolve(),

  body() {
    return document.getElementById("cc-sop-quick-body");
  },

  active() {
    return this.sops.find((row) => row.id === this.activeId) || null;
  },

  activeRecord() {
    const dateKey = this.activeDate || localDateKey();
    return (this.records || []).find((row) => row.date === dateKey) || null;
  },

  recentRecords(limit = 5) {
    return (this.records || [])
      .slice()
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, limit);
  },

  displayRun() {
    const sop = this.active();
    if (!sop || this.panel !== "run") return null;
    const record = this.activeRecord();
    if (record) return applyRunCompletions(sop, record.completedItemIds, record.completedAtById || {});
    return blankSopRun(sop);
  },

  goFullTab(openActive) {
    if (typeof switchTab === "function") switchTab("ent-tasks");
    if (typeof TASK_MANAGER !== "undefined" && TASK_MANAGER.setMode) TASK_MANAGER.setMode("sops");
    if (typeof window.CC_SOP_QUICK?.close === "function") window.CC_SOP_QUICK.close(true);
    if (openActive && this.activeId && typeof SOP_UI.openSop === "function") {
      const dateKey = this.activeDate || localDateKey();
      setTimeout(() => void SOP_UI.openSop(this.activeId, dateKey), 80);
    } else {
      setTimeout(() => void SOP_UI.mount(true), 80);
    }
  },

  async mount() {
    const body = this.body();
    if (!body) return;
    this.loading = true;
    this.panel = "browse";
    this.activeId = null;
    this.activeDate = null;
    this.status = "";
    this.render();
    try {
      this.sops = await listSops();
      this.records = [];
      this.error = "";
    } catch (err) {
      this.error = err?.message || "Could not load checklists";
    } finally {
      this.loading = false;
      this.render();
    }
  },

  async select(sopId) {
    this.status = "";
    this.error = "";
    if (!sopId) {
      this.activeId = null;
      this.activeDate = null;
      this.panel = "browse";
      this.records = [];
      this.render();
      return;
    }
    // Choosing a template → show recent dated records (+ New)
    this.activeId = sopId;
    this.activeDate = null;
    this.panel = "records";
    this.records = await listRecords(this.activeId);
    this.render();
  },

  async openRecord(dateKey) {
    if (!this.activeId || !dateKey) return;
    this.activeDate = dateKey;
    this.panel = "run";
    this.status = "";
    this.error = "";
    this.render();
  },

  async action(name, btn) {
    if (name === "open-full") {
      this.goFullTab(false);
      return;
    }
    if (name === "back-browse") {
      this.panel = "browse";
      this.activeId = null;
      this.activeDate = null;
      this.records = [];
      this.status = "";
      this.render();
      return;
    }
    if (name === "back-records") {
      this.panel = "records";
      this.activeDate = null;
      this.status = "";
      this.render();
      return;
    }
    if (name === "pick-template") {
      await this.select(btn.getAttribute("data-sop-id"));
      return;
    }
    if (name === "open-record") {
      await this.openRecord(btn.getAttribute("data-date"));
      return;
    }
    if (name === "new-run") {
      await this.startFreshRun();
      return;
    }
    if (name === "save") {
      await this.saveExplicit();
      return;
    }
    if (name === "complete") {
      await this.completeExplicit();
      return;
    }
    if (name === "toggle") {
      const sopId = btn.getAttribute("data-sop-id");
      const itemId = btn.getAttribute("data-item-id");
      this.toggleChain = this.toggleChain
        .catch(() => {})
        .then(async () => {
          const template = this.sops.find((row) => row.id === sopId);
          if (!template) return;
          const display = this.displayRun();
          const item = display?.sections?.flatMap((s) => s.items || []).find((i) => i.id === itemId);
          if (!item) return;
          const runDate = this.activeDate || localDateKey();
          const { sop: next, record } = await toggleItem(
            applyRunCompletions(
              template,
              (display.sections || []).flatMap((s) =>
                (s.items || []).filter((row) => row.completedToday).map((row) => row.id)
              ),
              Object.fromEntries(
                (display.sections || []).flatMap((s) =>
                  (s.items || [])
                    .filter((row) => row.completedToday && row.completedAt)
                    .map((row) => [row.id, row.completedAt])
                )
              )
            ),
            itemId,
            !item.completedToday,
            runDate
          );
          if (runDate === localDateKey()) {
            this.sops = this.sops.map((row) => (row.id === next.id ? next : row));
          }
          const others = (this.records || []).filter((row) => row.date !== record.date);
          this.records = [record, ...others].sort((a, b) => String(b.date).localeCompare(String(a.date)));
          this.status = `Autosaved ${record.title}`;
          if (SOP_UI.activeId === next.id) {
            if (runDate === localDateKey()) {
              SOP_UI.sops = SOP_UI.sops.map((row) => (row.id === next.id ? next : row));
            }
            const uiOthers = (SOP_UI.records || []).filter((row) => row.date !== record.date);
            SOP_UI.records = [record, ...uiOthers].sort((a, b) => String(b.date).localeCompare(String(a.date)));
            if (SOP_UI.view === "runner") SOP_UI.render();
          }
          this.render();
        });
      await this.toggleChain;
    }
  },

  async startFreshRun() {
    const sop = this.active();
    if (!sop) {
      this.error = "Pick a checklist first.";
      this.render();
      return;
    }
    const today = localDateKey();
    const blank = blankSopRun(sop);
    const freshRecord = stripUndefined({
      ...buildRunRecord(blank, today),
      finishedAt: undefined,
      completedCount: 0,
      completedItemIds: [],
      completedAtById: {}
    });
    persistLocalLog(sop.id, freshRecord);
    const userId = uid();
    if (userId) {
      try {
        await setDoc(doc(db(), "users", userId, "sops", sop.id, "logs", today), freshRecord, { merge: true });
      } catch {
        /* local already saved */
      }
    }
    if (today === localDateKey()) {
      const cleared = await saveSop({
        ...blank,
        lastTouchedDate: today,
        updatedAt: new Date().toISOString()
      });
      this.sops = this.sops.map((row) => (row.id === cleared.id ? cleared : row));
    }
    this.records = [freshRecord, ...(this.records || []).filter((row) => row.date !== today)];
    this.activeDate = today;
    this.panel = "run";
    this.status = `Started ${freshRecord.title}`;
    this.error = "";
    this.render();
  },

  async saveExplicit() {
    const run = this.displayRun();
    const sop = this.active();
    if (!run || !sop) {
      this.error = "Open a checklist run to save.";
      this.render();
      return;
    }
    const dateKey = this.activeDate || localDateKey();
    const record = await saveRunRecord(run, dateKey);
    const others = (this.records || []).filter((row) => row.date !== dateKey);
    this.records = [record, ...others];
    this.status = `Saved ${record.title}`;
    this.error = "";
    this.render();
  },

  async completeExplicit() {
    const run = this.displayRun();
    const sop = this.active();
    if (!run || !sop) {
      this.error = "Open a checklist run to complete.";
      this.render();
      return;
    }
    const dateKey = this.activeDate || localDateKey();
    const nowIso = new Date().toISOString();
    let record = stripUndefined({
      ...buildRunRecord(run, dateKey, nowIso),
      finishedAt: nowIso,
      completed: true
    });
    persistLocalLog(sop.id, record);
    const userId = uid();
    if (userId) {
      try {
        await setDoc(doc(db(), "users", userId, "sops", sop.id, "logs", dateKey), record, { merge: true });
      } catch (err) {
        console.warn("SOP complete cloud save failed; kept locally", err);
      }
    }
    if (dateKey === localDateKey()) {
      const next = {
        ...run,
        lastTouchedDate: dateKey,
        lastCompletedDate: dateKey,
        updatedAt: nowIso
      };
      await saveSop(next);
      this.sops = this.sops.map((row) => (row.id === next.id ? next : row));
    }
    const others = (this.records || []).filter((row) => row.date !== dateKey);
    this.records = [record, ...others];
    this.status = `Completed · stored as ${record.title}`;
    this.error = "";
    this.render();
  },

  render() {
    const body = this.body();
    if (!body) return;
    const sop = this.active();
    const run = this.displayRun();
    const today = localDateKey();
    const record = this.activeRecord();

    if (this.loading) {
      body.innerHTML = `<p class="text-[11px] text-slate-500 px-1 py-2">Loading checklists…</p>`;
      return;
    }

    const viewingLabel = `<label class="block text-[9px] uppercase tracking-[0.12em] text-slate-500 mb-1">Viewing</label>`;

    if (this.panel === "browse") {
      const rows = this.sops.length
        ? this.sops
            .map(
              (row) => `<button type="button" data-sop-quick-action="pick-template" data-sop-id="${escapeHtml(row.id)}" class="w-full text-left group px-3 py-2.5 rounded-xl hover:bg-white/[0.04] transition flex items-center gap-2">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-400/90 shrink-0"></span>
              <span class="min-w-0 flex-1">
                <span class="block text-[12px] font-semibold text-slate-100 truncate">${escapeHtml(row.title)}</span>
                <span class="block text-[9px] text-slate-500 mt-0.5">${escapeHtml(kindLabel(row.kind))} · ${escapeHtml(cadenceLabel(row.cadence))}</span>
              </span>
              <i class="fa-solid fa-chevron-right text-[8px] text-slate-600 group-hover:text-amber-400/80"></i>
            </button>`
            )
            .join("")
        : `<p class="text-[10px] text-slate-500 px-1 py-2">No checklist templates yet. Create one in Task Manager → Checklists &amp; SOPs.</p>`;

      body.innerHTML = `<div class="space-y-3">
        ${viewingLabel}
        <div class="rounded-xl ring-1 ring-white/[0.06] bg-white/[0.02] p-1 space-y-0.5">${rows}</div>
        ${this.error ? `<p class="text-[10px] text-rose-400">${escapeHtml(this.error)}</p>` : ""}
        ${this.status ? `<p class="text-[10px] text-emerald-400/90 truncate">${escapeHtml(this.status)}</p>` : ""}
      </div>`;
      return;
    }

    if (this.panel === "records" && sop) {
      const recent = this.recentRecords(5);
      const rows = recent.length
        ? recent
            .map((row) => {
              const label = brandTitle(row.title || formatRecordTitle(row.date, sop.title));
              const doneBit = `${row.completedCount || 0}/${row.totalCount || countItems(sop)}`;
              const meta = row.finishedAt ? `${doneBit} · completed` : row.date === today ? `${doneBit} · today` : doneBit;
              return `<button type="button" data-sop-quick-action="open-record" data-date="${escapeHtml(row.date)}" class="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/[0.04] transition">
                <div class="text-[11px] font-semibold text-slate-100 truncate">${escapeHtml(label)}</div>
                <div class="text-[9px] text-slate-500 mt-0.5">${escapeHtml(meta)}</div>
              </button>`;
            })
            .join("")
        : `<p class="text-[10px] text-slate-500 px-3 py-3">No dated records yet.</p>`;

      body.innerHTML = `<div class="space-y-3">
        <div class="flex items-center gap-2">
          <button type="button" data-sop-quick-action="back-browse" class="text-[9px] font-semibold px-2 py-1 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.05]"><i class="fa-solid fa-arrow-left text-[8px] mr-1"></i>All</button>
          <div class="min-w-0 flex-1">
            <div class="text-[9px] uppercase tracking-[0.12em] text-slate-500">Viewing</div>
            <div class="text-[12px] font-semibold text-slate-50 truncate">${escapeHtml(sop.title)}</div>
          </div>
        </div>
        <div class="rounded-xl ring-1 ring-white/[0.06] bg-white/[0.02] p-1 space-y-0.5">
          <button type="button" data-sop-quick-action="new-run" class="w-full text-left px-3 py-2.5 rounded-xl hover:bg-amber-500/10 transition flex items-center gap-2">
            <span class="text-[11px] font-bold text-amber-300">+ New</span>
            <span class="text-[9px] text-slate-500">Start a fresh checklist</span>
          </button>
          <div class="h-px bg-white/[0.06] mx-2"></div>
          ${rows}
        </div>
        ${this.error ? `<p class="text-[10px] text-rose-400">${escapeHtml(this.error)}</p>` : ""}
        ${this.status ? `<p class="text-[10px] text-emerald-400/90 truncate">${escapeHtml(this.status)}</p>` : ""}
      </div>`;
      return;
    }

    if (this.panel === "run" && sop && run) {
      const dateKey = this.activeDate || today;
      const itemsHtml = sortedSections(run)
        .map((section) => {
          const rows = (section.items || [])
            .map((item) => {
              const doneItem = !!item.completedToday;
              return `<div class="group flex items-center gap-2 px-1.5 py-1.5 rounded-lg hover:bg-white/[0.03]">
                <span class="text-[9px] text-slate-500 shrink-0 w-[3.75rem] truncate">${item.timeOfDay ? escapeHtml(item.timeOfDay) : ""}</span>
                <span class="min-w-0 flex-1 text-[11px] leading-snug ${doneItem ? "line-through text-slate-500/80" : "text-slate-100"}">${escapeHtml(item.label)}</span>
                <button type="button" data-sop-quick-action="toggle" data-sop-id="${escapeHtml(sop.id)}" data-item-id="${escapeHtml(item.id)}" aria-label="Toggle ${escapeHtml(item.label)}" class="w-[16px] h-[16px] rounded-full flex items-center justify-center shrink-0 transition-all ${doneItem ? "bg-amber-500 border border-amber-400 text-slate-950" : "border border-slate-600/80 bg-transparent text-transparent group-hover:border-amber-500/50"}">${doneItem ? '<i class="fa-solid fa-check text-[8px]"></i>' : ""}</button>
              </div>`;
            })
            .join("");
          return `<section class="space-y-0.5">
            <div class="flex items-center gap-1.5 px-1.5 pt-1">
              <span class="w-1.5 h-1.5 rounded-full bg-amber-400/90 shrink-0"></span>
              <h3 class="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500 truncate">${escapeHtml(section.title)}</h3>
            </div>
            ${rows}
          </section>`;
        })
        .join("");

      const done = countDone(run);
      const total = countItems(run);
      const heading = brandTitle(record?.title || formatRecordTitle(dateKey, sop.title));
      const completed = !!(record && record.finishedAt);

      body.innerHTML = `
        <div class="space-y-3">
          <button type="button" data-sop-quick-action="back-records" class="text-[9px] font-semibold px-2 py-1 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.05]"><i class="fa-solid fa-arrow-left text-[8px] mr-1"></i>${escapeHtml(sop.title)}</button>
          <div class="min-w-0">
            <div class="text-[12px] font-semibold text-slate-50 truncate">${escapeHtml(heading)}</div>
            <div class="text-[9px] text-slate-500 mt-0.5">${escapeHtml(kindLabel(sop.kind))} · ${done}/${total}${completed ? " · completed" : record ? " · in progress" : ""}</div>
          </div>
          ${this.error ? `<p class="text-[10px] text-rose-400">${escapeHtml(this.error)}</p>` : ""}
          ${this.status ? `<p class="text-[10px] text-emerald-400/90 truncate">${escapeHtml(this.status)}</p>` : ""}
          <div class="space-y-2">${itemsHtml || `<p class="text-[10px] text-slate-500 px-1">No items in this checklist.</p>`}</div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
            <button type="button" data-sop-quick-action="save" class="text-[9px] font-semibold px-2.5 py-1.5 rounded-full text-slate-200 ring-1 ring-white/10 hover:bg-white/[0.05] transition">Save</button>
            <button type="button" data-sop-quick-action="complete" class="text-[9px] font-bold px-2.5 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 transition">${completed ? "Completed" : "Complete"}</button>
          </div>
        </div>
      `;
      return;
    }

    body.innerHTML = `<div class="space-y-2">
      <p class="text-[10px] text-slate-500">Select a checklist to continue.</p>
      <button type="button" data-sop-quick-action="back-browse" class="text-[9px] font-semibold text-amber-300">Back</button>
    </div>`;
  }
};

window.DIMAD_SOPS = {
  mount: (force) => SOP_UI.mount(!!force),
  listSops,
  saveSop,
  deleteSop,
  parseSmartPaste,
  quickMount: () => SOP_QUICK.mount(),
  quickSelect: (sopId) => SOP_QUICK.select(sopId),
  quickAction: (name, btn) => {
    if (name === "pick") {
      return SOP_QUICK.select(btn.getAttribute("data-sop-id"));
    }
    return SOP_QUICK.action(name, btn);
  }
};
