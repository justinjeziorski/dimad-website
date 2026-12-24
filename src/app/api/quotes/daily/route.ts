import { NextResponse } from "next/server";
import { getDailyQuote, secondsUntilNextUtcMidnight } from "@/lib/quotes";

export const runtime = "nodejs";

export async function GET() {
  try {
    const quote = await getDailyQuote();
    const maxAge = secondsUntilNextUtcMidnight();
    const cacheControl =
      quote.source === "emergency_fallback"
        ? "no-store"
        : `public, s-maxage=${maxAge}, stale-while-revalidate=300`;
    return NextResponse.json(
      {
        quote: quote.quote,
        author: quote.author,
        context: quote.context,
        date: quote.date,
        source: quote.source
      },
      {
        headers: {
          "Cache-Control": cacheControl
        }
      }
    );
  } catch (error) {
    console.error("GET /api/quotes/daily failed:", error);
    return NextResponse.json({ error: "quote_unavailable" }, { status: 500 });
  }
}
