import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { addUtcDays, isUtcDateKey, utcTodayKey } from "./date";
import { clearDailyQuoteCache, DAILY_QUOTES_COLLECTION } from "./getDailyQuote";
import { clearDailyQuotesListCache, listDailyQuotes } from "./listDailyQuotes";
import type { ListedDailyQuote } from "./quoteArchive";
import type { QuoteFields } from "./types";

export const DAILY_QUOTE_SCHEDULE_COLLECTION = "daily_quote_schedule";
export const DAILY_QUOTE_SCHEDULE_DOC = "current";

export type QuoteScheduleState = {
  today: string;
  horizonStart: string;
  horizonEnd: string;
  removedDates: string[];
  openDates: string[];
};

type ScheduleDoc = {
  horizonStart?: string;
  horizonEnd?: string;
  removedDates?: unknown;
};

function asDateList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item) => String(item || "").trim()).filter(isUtcDateKey))].sort();
}

function maxDate(a: string, b: string): string {
  return a >= b ? a : b;
}

function quoteFields(data: Record<string, unknown> | undefined): QuoteFields | null {
  const quote = String(data?.quote || "").trim();
  const author = String(data?.author || "").trim();
  const context = String(data?.context || "").trim();
  if (!quote || !author) return null;
  return { quote, author, context };
}

function latestUpcomingDate(quotes: ListedDailyQuote[], today: string): string {
  return quotes.reduce((latest, item) => {
    if (!item?.date || item.date < today) return latest;
    return maxDate(latest, item.date);
  }, today);
}

function earliestUpcomingDate(quotes: ListedDailyQuote[], today: string): string | null {
  return quotes.reduce<string | null>((earliest, item) => {
    if (!item?.date || item.date < today) return earliest;
    if (!earliest || item.date < earliest) return item.date;
    return earliest;
  }, null);
}

function scheduleFloor(today: string, horizonStart: string): string {
  return horizonStart > today ? horizonStart : today;
}

function buildOpenDates(start: string, horizonEnd: string, removedDates: string[]): string[] {
  const removed = new Set(removedDates);
  const dates: string[] = [];
  let cursor = start;
  while (cursor <= horizonEnd) {
    if (!removed.has(cursor)) dates.push(cursor);
    cursor = addUtcDays(cursor, 1);
  }
  return dates;
}

async function readMeta(): Promise<ScheduleDoc> {
  const snap = await getAdminDb()
    .collection(DAILY_QUOTE_SCHEDULE_COLLECTION)
    .doc(DAILY_QUOTE_SCHEDULE_DOC)
    .get();
  return (snap.data() || {}) as ScheduleDoc;
}

async function writeMeta(
  horizonEnd: string,
  removedDates: string[],
  horizonStart?: string
): Promise<void> {
  await getAdminDb()
    .collection(DAILY_QUOTE_SCHEDULE_COLLECTION)
    .doc(DAILY_QUOTE_SCHEDULE_DOC)
    .set(
      {
        horizonEnd,
        removedDates,
        ...(horizonStart ? { horizonStart } : {}),
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
}

export async function getQuoteScheduleState(
  quotes?: ListedDailyQuote[]
): Promise<QuoteScheduleState> {
  const today = utcTodayKey();
  const listed = quotes || (await listDailyQuotes({ bypassCache: true }));
  const meta = await readMeta();
  const latest = latestUpcomingDate(listed, today);
  const firstUpcoming = earliestUpcomingDate(listed, today);
  const storedEnd = isUtcDateKey(String(meta.horizonEnd || "")) ? String(meta.horizonEnd) : today;
  const storedStart = isUtcDateKey(String(meta.horizonStart || "")) ? String(meta.horizonStart) : "";
  const inferredStart = storedStart || (firstUpcoming && firstUpcoming > today ? firstUpcoming : today);
  const horizonStart = inferredStart;
  const horizonEnd = maxDate(maxDate(storedEnd, latest), scheduleFloor(today, horizonStart));
  const floor = scheduleFloor(today, horizonStart);
  const removedDates = asDateList(meta.removedDates).filter((date) => date >= floor && date <= horizonEnd);
  if (horizonEnd !== storedEnd || horizonStart !== storedStart) {
    await writeMeta(horizonEnd, removedDates, horizonStart);
  }
  return {
    today,
    horizonStart,
    horizonEnd,
    removedDates,
    openDates: buildOpenDates(floor, horizonEnd, removedDates)
  };
}

export async function ensureScheduleDate(date: string): Promise<QuoteScheduleState> {
  if (!isUtcDateKey(date)) throw new Error("invalid_date");
  const state = await getQuoteScheduleState();
  if (date < state.today) return state;
  const horizonEnd = maxDate(state.horizonEnd, date);
  const horizonStart = date < state.horizonStart ? date : state.horizonStart;
  const removedDates = state.removedDates.filter((item) => item !== date);
  await writeMeta(horizonEnd, removedDates, horizonStart);
  return getQuoteScheduleState();
}

export async function addNextScheduleDay(): Promise<QuoteScheduleState> {
  const state = await getQuoteScheduleState();
  const next = addUtcDays(state.horizonEnd, 1);
  const removedDates = state.removedDates.filter((item) => item !== next);
  await writeMeta(next, removedDates, state.horizonStart);
  return getQuoteScheduleState();
}

export async function deleteFutureQuoteDate(date: string): Promise<QuoteScheduleState> {
  if (!isUtcDateKey(date)) throw new Error("invalid_date");
  const today = utcTodayKey();
  if (date <= today) throw new Error("future_date_required");

  const db = getAdminDb();
  await db.collection(DAILY_QUOTES_COLLECTION).doc(date).delete();
  clearDailyQuoteCache();
  clearDailyQuotesListCache();

  const state = await getQuoteScheduleState();
  let horizonEnd = state.horizonEnd;
  const removed = new Set(state.removedDates);
  removed.add(date);

  const floor = scheduleFloor(today, state.horizonStart);
  while (horizonEnd > floor && removed.has(horizonEnd)) {
    removed.delete(horizonEnd);
    horizonEnd = addUtcDays(horizonEnd, -1);
  }

  await writeMeta(
    horizonEnd,
    [...removed].filter((item) => item >= floor && item <= horizonEnd).sort(),
    state.horizonStart
  );
  return getQuoteScheduleState();
}

export async function moveDailyQuote(from: string, to: string): Promise<{
  from: string;
  to: string;
  swapped: boolean;
}> {
  if (!isUtcDateKey(from) || !isUtcDateKey(to)) throw new Error("invalid_date");
  if (from === to) throw new Error("same_date");

  const today = utcTodayKey();
  if (to < today) throw new Error("past_target");

  const db = getAdminDb();
  const fromRef = db.collection(DAILY_QUOTES_COLLECTION).doc(from);
  const toRef = db.collection(DAILY_QUOTES_COLLECTION).doc(to);

  const swapped = await db.runTransaction(async (tx) => {
    const [fromSnap, toSnap] = await Promise.all([tx.get(fromRef), tx.get(toRef)]);
    const fromQuote = quoteFields(fromSnap.data() as Record<string, unknown> | undefined);
    if (!fromQuote) throw new Error("source_empty");
    const toQuote = quoteFields(toSnap.data() as Record<string, unknown> | undefined);

    tx.set(
      toRef,
      {
        ...fromQuote,
        date: to,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    if (toQuote) {
      tx.set(
        fromRef,
        {
          ...toQuote,
          date: from,
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
      return true;
    }

    tx.delete(fromRef);
    return false;
  });

  clearDailyQuoteCache();
  clearDailyQuotesListCache();
  await ensureScheduleDate(from < today ? to : from);
  await ensureScheduleDate(to);
  return { from, to, swapped };
}
