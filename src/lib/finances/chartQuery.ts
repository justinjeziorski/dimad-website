import { groupByFinanceGranularity, isRefundRow } from "@/lib/finances/ledgerEngine";
import type { CashPoint, ChartRangePreset, ChartViewState } from "@/lib/finances/types";
import type { LedgerSource, UnifiedTransaction } from "@/lib/revenue/types";

export const SOURCE_LABELS: Record<LedgerSource, string> = {
  stripe: "Stripe",
  shopify: "Shopify",
  gumroad: "Gumroad",
  patreon: "Patreon",
  lemon_squeezy: "Lemon Squeezy",
  plaid: "Plaid",
  manual: "Manual"
};

export const RANGE_PRESETS: ChartRangePreset[] = ["7D", "30D", "90D", "12M"];

export function defaultChartView(sources: LedgerSource[]): ChartViewState {
  return {
    range: "30D",
    grouping: "weekly",
    sources,
    currency: "USD",
    category: "all",
    showNet: false
  };
}

export function chartWindow(view: ChartViewState, now = new Date()) {
  const to = new Date(now);
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (view.range === "7D") from.setDate(from.getDate() - 6);
  else if (view.range === "30D") from.setDate(from.getDate() - 29);
  else if (view.range === "90D") from.setDate(from.getDate() - 89);
  else from.setFullYear(from.getFullYear() - 1);
  return { from, to };
}

/**
 * Frankfurter quotes `rates[quote]` as units of quote per 1 unit of the display base.
 * A row in EUR with base USD converts as amount / rates.EUR.
 */
export function toDisplayAmount(
  amount: number,
  currency: string | undefined,
  display: string,
  rates: Record<string, number>,
  ratesReady: boolean
): number | null {
  const from = (currency || display || "USD").toUpperCase();
  const target = (display || "USD").toUpperCase();
  if (!Number.isFinite(amount)) return null;
  if (from === target) return amount;
  if (!ratesReady) return null;
  const rate = rates[from];
  if (!Number.isFinite(rate) || rate <= 0) return null;
  return amount / rate;
}

function inWindow(row: UnifiedTransaction, from: Date, to: Date) {
  const time = Date.parse(row.date);
  return Number.isFinite(time) && time >= from.getTime() && time <= to.getTime();
}

export function categoryLabel(row: UnifiedTransaction) {
  const label = (row.category || "").trim();
  return label || "Uncategorized";
}

function rowFlow(row: UnifiedTransaction, category: string) {
  const amount = Math.abs(row.amount || 0);
  if (isRefundRow(row)) return { revenue: -amount, expenses: 0, include: true };
  if (row.type === "REVENUE") {
    const fees = category === "all" ? Math.abs(row.feeAmount || 0) : 0;
    return { revenue: amount, expenses: fees, include: true };
  }
  if (row.type === "EXPENSE" && !row.excluded) {
    if (category !== "all" && categoryLabel(row) !== category) return { revenue: 0, expenses: 0, include: false };
    return { revenue: 0, expenses: amount, include: true };
  }
  return { revenue: 0, expenses: 0, include: false };
}

export function buildCashModel(
  rows: UnifiedTransaction[],
  view: ChartViewState,
  rates: Record<string, number>,
  ratesReady: boolean
) {
  const window = chartWindow(view);
  const sources = new Set(view.sources);
  const scoped = rows.filter((row) => inWindow(row, window.from, window.to) && sources.has(row.source));
  const buckets = groupByFinanceGranularity(scoped, view.grouping, window);
  const skipped = new Set<string>();

  const points: CashPoint[] = buckets.map((bucket) => {
    let revenue = 0;
    let expenses = 0;
    const items: UnifiedTransaction[] = [];
    for (const row of bucket.items) {
      const flow = rowFlow(row, view.category);
      if (!flow.include) continue;
      const inflow = toDisplayAmount(flow.revenue, row.currency, view.currency, rates, ratesReady);
      const outflow = toDisplayAmount(flow.expenses, row.currency, view.currency, rates, ratesReady);
      if (inflow == null || outflow == null) {
        skipped.add((row.currency || "USD").toUpperCase());
        continue;
      }
      revenue += inflow;
      expenses += outflow;
      items.push(row);
    }
    return {
      key: bucket.key,
      label: bucket.label,
      revenue,
      expenses,
      net: revenue - expenses,
      items
    };
  });

  const totals = points.reduce(
    (sum, point) => ({
      revenue: sum.revenue + point.revenue,
      expenses: sum.expenses + point.expenses,
      net: sum.net + point.net
    }),
    { revenue: 0, expenses: 0, net: 0 }
  );

  const categories = [
    ...new Set(
      scoped.filter((row) => row.type === "EXPENSE" && !row.excluded).map((row) => categoryLabel(row))
    )
  ].sort((a, b) => a.localeCompare(b));

  return { window, points, totals, categories, skipped: [...skipped] };
}
