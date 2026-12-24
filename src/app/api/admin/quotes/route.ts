import { NextRequest } from "next/server";
import { requireDimAdminAccess } from "@/lib/dim/admin-auth";
import { jsonDimError } from "@/lib/dim/errors";
import {
  addNextScheduleDay,
  deleteFutureQuoteDate,
  getDailyQuote,
  getQuoteScheduleState,
  isUtcDateKey,
  listDailyQuotes,
  moveDailyQuote,
  saveDailyQuote,
  utcTodayKey
} from "@/lib/quotes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function adminPayload() {
  const quotes = await listDailyQuotes({ bypassCache: true });
  const [todayQuote, schedule] = await Promise.all([
    getDailyQuote(),
    getQuoteScheduleState(quotes)
  ]);
  return {
    ok: true,
    today: utcTodayKey(),
    todayQuote,
    quotes,
    schedule
  };
}

function quoteError(err: unknown) {
  if (!(err instanceof Error)) return null;
  const messages: Record<string, { status: number; message: string }> = {
    quote_required: { status: 400, message: "Add the quote text before saving." },
    author_required: { status: 400, message: "Add the author before saving." },
    invalid_date: { status: 400, message: "Use a UTC date like 2026-12-24." },
    future_date_required: { status: 400, message: "Only future dates can be deleted." },
    source_empty: { status: 400, message: "That day does not have a quote to move." },
    past_target: { status: 400, message: "Quotes can only be moved onto today or a future day." },
    same_date: { status: 400, message: "Drop the quote on a different day." }
  };
  const mapped = messages[err.message];
  if (!mapped) return null;
  return Response.json({ ok: false, error: err.message, message: mapped.message }, { status: mapped.status });
}

export async function GET(req: NextRequest) {
  try {
    await requireDimAdminAccess(req);
    return Response.json(await adminPayload());
  } catch (err) {
    return jsonDimError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireDimAdminAccess(req);
    const body = (await req.json().catch(() => ({}))) as {
      action?: string;
      date?: string;
      from?: string;
      to?: string;
      quote?: string;
      author?: string;
      context?: string;
    };
    const action = String(body.action || "save");

    if (action === "nextDay") {
      await addNextScheduleDay();
      return Response.json(await adminPayload());
    }

    if (action === "delete") {
      const date = String(body.date || "").trim();
      if (!isUtcDateKey(date)) {
        return Response.json(
          { ok: false, error: "invalid_date", message: "Use a UTC date like 2026-12-24." },
          { status: 400 }
        );
      }
      await deleteFutureQuoteDate(date);
      return Response.json(await adminPayload());
    }

    if (action === "move") {
      const from = String(body.from || "").trim();
      const to = String(body.to || "").trim();
      if (!isUtcDateKey(from) || !isUtcDateKey(to)) {
        return Response.json(
          { ok: false, error: "invalid_date", message: "Use a UTC date like 2026-12-24." },
          { status: 400 }
        );
      }
      const moved = await moveDailyQuote(from, to);
      return Response.json({ ...(await adminPayload()), moved });
    }

    const date = String(body.date || "").trim();
    if (!isUtcDateKey(date)) {
      return Response.json(
        { ok: false, error: "invalid_date", message: "Use a UTC date like 2026-12-24." },
        { status: 400 }
      );
    }

    const saved = await saveDailyQuote({
      date,
      quote: String(body.quote || ""),
      author: String(body.author || ""),
      context: String(body.context || ""),
      updatedBy: admin.uid
    });

    return Response.json({
      ...(await adminPayload()),
      saved,
      scheduled: true
    });
  } catch (err) {
    return quoteError(err) || jsonDimError(err);
  }
}
