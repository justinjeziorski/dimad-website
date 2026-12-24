import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { isUtcDateKey } from "./date";
import { clearDailyQuoteCache, DAILY_QUOTES_COLLECTION } from "./getDailyQuote";
import { clearDailyQuotesListCache } from "./listDailyQuotes";
import { ensureScheduleDate } from "./schedule";
import type { QuoteFields } from "./types";

export type SavedDailyQuote = QuoteFields & {
  date: string;
  created: boolean;
};

function asTrimmed(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Upsert one Quote of the Day into `daily_quotes/{YYYY-MM-DD}`.
 * The document ID is the UTC schedule key, so saving a date publishes that day's quote.
 */
export async function saveDailyQuote(input: {
  date: string;
  quote: string;
  author: string;
  context?: string;
  updatedBy?: string | null;
}): Promise<SavedDailyQuote> {
  const date = asTrimmed(input.date);
  const quote = asTrimmed(input.quote);
  const author = asTrimmed(input.author);
  const context = asTrimmed(input.context);

  if (!isUtcDateKey(date)) {
    throw new Error("invalid_date");
  }
  if (!quote) {
    throw new Error("quote_required");
  }
  if (!author) {
    throw new Error("author_required");
  }

  const db = getAdminDb();
  const ref = db.collection(DAILY_QUOTES_COLLECTION).doc(date);
  const existing = await ref.get();
  const created = !existing.exists;

  await ref.set(
    {
      quote,
      author,
      context,
      date,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: input.updatedBy || null,
      ...(created ? { createdAt: FieldValue.serverTimestamp() } : {})
    },
    { merge: true }
  );

  clearDailyQuoteCache();
  clearDailyQuotesListCache();
  await ensureScheduleDate(date);

  return { date, quote, author, context, created };
}
