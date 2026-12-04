/**
 * Finances Command Center ledger engine.
 * Reuses the revenue UnifiedTransaction schema + adapters; adds institutional
 * partitions, flow models, and executive briefing generation.
 */
export {
  channelBreakdown,
  comparisonWindow,
  computeKpis,
  detectRecurringExpenses,
  filterLedger,
  formatDelta,
  money,
  mergeLiveAndMock,
  generateMockLedger,
  runLocalAnalyst,
  timeframeWindow
} from "@/lib/revenue/ledgerEngine";

export type { UnifiedTransaction } from "@/lib/revenue/types";

import {
  computeKpis,
  detectRecurringExpenses,
  formatDelta,
  money
} from "@/lib/revenue/ledgerEngine";
import type { UnifiedTransaction } from "@/lib/revenue/types";
import type { ExecutiveBriefing, FinanceGrouping, LedgerPartition } from "@/lib/finances/types";

const COGS_HINTS = [
  "cogs",
  "cost of goods",
  "cost of sales",
  "inventory",
  "fulfillment",
  "shipping",
  "product cost",
  "wholesale",
  "manufacturer"
];

function isCogsCategory(category: string): boolean {
  const c = category.toLowerCase();
  return COGS_HINTS.some((h) => c.includes(h));
}

export function isRefundRow(row: UnifiedTransaction): boolean {
  const text = `${row.category} ${row.notes || ""} ${row.merchantOrCustomer || ""}`.toLowerCase();
  return /refund|dispute|chargeback/.test(text);
}

/** Partition a filtered ledger into institutional P&L buckets. */
export function partitionLedger(rows: UnifiedTransaction[]): LedgerPartition {
  const grossRevenue = rows.filter((r) => r.type === "REVENUE");
  const expenses = rows.filter((r) => r.type === "EXPENSE" && !r.excluded);
  const cogs = expenses.filter((r) => isCogsCategory(r.category));
  const opex = expenses.filter((r) => !isCogsCategory(r.category));
  const recurringMrr = grossRevenue.filter((r) => r.isRecurring);
  const oneTimeSales = grossRevenue.filter((r) => !r.isRecurring);

  const fees = grossRevenue.reduce((s, r) => s + (r.feeAmount || 0), 0);
  const grossRevenueTotal = grossRevenue.reduce((s, r) => s + r.amount, 0);
  const cogsTotal = cogs.reduce((s, r) => s + r.amount, 0);
  const opexTotal = opex.reduce((s, r) => s + r.amount, 0);
  const mrrTotal = recurringMrr.reduce((s, r) => {
    if (r.recurringInterval === "annual") return s + r.amount / 12;
    if (r.recurringInterval === "weekly") return s + r.amount * 4.345;
    return s + r.amount;
  }, 0);
  const oneTimeTotal = oneTimeSales.reduce((s, r) => s + r.amount, 0);
  const netProfit = grossRevenueTotal - fees - cogsTotal - opexTotal;

  return {
    grossRevenue,
    cogs,
    opex,
    recurringMrr,
    oneTimeSales,
    fees,
    grossRevenueTotal,
    cogsTotal,
    opexTotal,
    netProfit,
    mrrTotal,
    oneTimeTotal
  };
}

export function buildExecutiveBriefing(
  current: UnifiedTransaction[],
  previous: UnifiedTransaction[] = []
): ExecutiveBriefing {
  const kpis = computeKpis(current, previous);
  const part = partitionLedger(current);
  const recurring = detectRecurringExpenses(current.filter((r) => r.type === "EXPENSE"));
  const bullets: string[] = [];

  // Bullet 1 — recurring coverage / profitability posture
  const fixedBurn = kpis.monthlyRecurringBurn || part.opexTotal;
  if (part.mrrTotal > 0 && fixedBurn > 0) {
    const coverage = (part.mrrTotal / fixedBurn) * 100;
    if (coverage >= 100) {
      bullets.push(
        `Your baseline SaaS MRR (${money(part.mrrTotal)}/mo) now covers ${coverage.toFixed(0)}% of fixed monthly OpEx — you are profitable on recurring cash flow alone.`
      );
    } else {
      bullets.push(
        `MRR (${money(part.mrrTotal)}/mo) covers ${coverage.toFixed(0)}% of recurring OpEx (${money(fixedBurn)}/mo). Closing the gap needs ~${money(fixedBurn - part.mrrTotal)} more monthly recurring revenue.`
      );
    }
  } else if (kpis.netProfit >= 0) {
    bullets.push(
      `Period net profit is ${money(kpis.netProfit)} at a ${kpis.marginPct.toFixed(1)}% margin on ${money(kpis.grossRevenue)} gross.`
    );
  } else {
    bullets.push(
      `Operating at a ${money(Math.abs(kpis.netProfit))} deficit this period (${kpis.marginPct.toFixed(1)}% margin). Prioritize fee drag and top OpEx lines.`
    );
  }

  // Bullet 2 — MoM / period variance
  const grossDelta = kpis.deltas.grossRevenue;
  const profitDelta = kpis.deltas.netProfit;
  if (grossDelta != null || profitDelta != null) {
    const g = grossDelta == null ? "n/a" : formatDelta(grossDelta);
    const pr = profitDelta == null ? "n/a" : formatDelta(profitDelta);
    bullets.push(
      `Period-over-period: Gross ${g}, Net Profit ${pr}. ${
        (grossDelta ?? 0) < -10
          ? "Revenue contraction is material — isolate channel mix before cutting burn."
          : (profitDelta ?? 0) < -15
            ? "Profit compressed faster than revenue — check SaaS tool inflation and fee spikes."
            : "Trajectory is stable enough to hold runway assumptions."
      }`
    );
  } else {
    bullets.push(
      `${part.oneTimeTotal > part.mrrTotal ? "One-time sales dominate this window — convert wins into recurring offers." : "Recurring revenue is the primary engine this period."} One-time ${money(part.oneTimeTotal)} vs MRR-normalized ${money(part.mrrTotal)}.`
    );
  }

  // Bullet 3 — anomaly / action
  const topSub = recurring[0];
  const feeDrag = part.grossRevenueTotal > 0 ? (part.fees / part.grossRevenueTotal) * 100 : 0;
  if (topSub && topSub.monthlyAmount >= Math.max(50, fixedBurn * 0.08)) {
    bullets.push(
      `Largest recurring burn: ${topSub.merchant} at ${money(topSub.monthlyAmount)}/mo (${topSub.interval}). Review before the next renewal — ${(topSub.confidence * 100).toFixed(0)}% match confidence.`
    );
  } else if (feeDrag >= 8) {
    bullets.push(
      `Platform fees are ${feeDrag.toFixed(1)}% of gross (${money(part.fees)}). Negotiate rates or shift volume to lower-fee channels.`
    );
  } else if (part.cogsTotal > 0 && part.grossRevenueTotal > 0) {
    const cogsPct = (part.cogsTotal / part.grossRevenueTotal) * 100;
    bullets.push(
      `COGS is ${cogsPct.toFixed(1)}% of gross (${money(part.cogsTotal)}). ${
        cogsPct > 35
          ? "Contribution margin is tight — revisit unit economics."
          : "Contribution margin leaves room for growth spend."
      }`
    );
  } else {
    bullets.push(
      `${recurring.length} recurring merchants detected · monthly burn ≈ ${money(kpis.monthlyRecurringBurn)}. Keep a 3-month cash buffer against that burn floor.`
    );
  }

  while (bullets.length < 3) {
    bullets.push(`${current.length} ledger rows in view · ${money(kpis.grossRevenue)} gross.`);
  }

  return {
    title: "Executive briefing",
    bullets: [bullets[0]!, bullets[1]!, bullets[2]!],
    generatedAt: new Date().toISOString()
  };
}

/** Approximate runway in months from cash proxy (net profit buffer) vs burn. */
export function estimateRunwayMonths(
  cashBalanceProxy: number,
  monthlyBurn: number
): number | null {
  if (monthlyBurn <= 0) return null;
  if (cashBalanceProxy <= 0) return 0;
  return cashBalanceProxy / monthlyBurn;
}

function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function weekStart(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = x.getDay();
  x.setDate(x.getDate() + (day === 0 ? -6 : 1 - day));
  return x;
}

function quarterKey(d: Date) {
  const q = Math.floor(d.getMonth() / 3) + 1;
  return `${d.getFullYear()}-Q${q}`;
}

function bucketMeta(d: Date, grouping: FinanceGrouping): { key: string; label: string } {
  if (grouping === "daily") {
    return {
      key: isoDay(d),
      label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
    };
  }
  if (grouping === "weekly") {
    const ws = weekStart(d);
    return {
      key: isoDay(ws),
      label: `W/o ${ws.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
    };
  }
  if (grouping === "quarterly") {
    const key = quarterKey(d);
    return { key, label: key };
  }
  return {
    key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
    label: d.toLocaleDateString(undefined, { month: "short", year: "2-digit" })
  };
}

function addStep(d: Date, grouping: FinanceGrouping) {
  const next = new Date(d.getTime());
  if (grouping === "daily") next.setDate(next.getDate() + 1);
  else if (grouping === "weekly") next.setDate(next.getDate() + 7);
  else if (grouping === "quarterly") next.setMonth(next.getMonth() + 3);
  else next.setMonth(next.getMonth() + 1);
  return next;
}

function slotStart(d: Date, grouping: FinanceGrouping) {
  if (grouping === "weekly") return weekStart(d);
  if (grouping === "monthly") return new Date(d.getFullYear(), d.getMonth(), 1);
  if (grouping === "quarterly") return new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Every contiguous bucket from `from` through `to`, including empty periods. */
export function enumerateFinanceSlots(
  from: Date,
  to: Date,
  grouping: FinanceGrouping
): Array<{ key: string; label: string }> {
  const slots: Array<{ key: string; label: string }> = [];
  const end = slotStart(to, grouping).getTime();
  let cursor = slotStart(from, grouping);
  let guard = 0;
  while (cursor.getTime() <= end && guard < 400) {
    const meta = bucketMeta(cursor, grouping);
    if (!slots.some((slot) => slot.key === meta.key)) slots.push(meta);
    cursor = addStep(cursor, grouping);
    guard += 1;
  }
  return slots;
}

/** Group filtered rows into chart buckets by explicit finance grouping. */
export function groupByFinanceGranularity(
  rows: UnifiedTransaction[],
  grouping: FinanceGrouping,
  range?: { from: Date; to: Date }
): Array<{ key: string; label: string; items: UnifiedTransaction[] }> {
  const map = new Map<string, UnifiedTransaction[]>();
  const labels = new Map<string, string>();
  for (const row of rows) {
    const d = new Date(row.date);
    if (!Number.isFinite(d.getTime())) continue;
    const { key, label } = bucketMeta(d, grouping);
    const list = map.get(key) || [];
    list.push(row);
    map.set(key, list);
    if (!labels.has(key)) labels.set(key, label);
  }
  if (!range) {
    return Array.from(map.keys())
      .sort()
      .map((key) => ({
        key,
        label: labels.get(key) || key,
        items: map.get(key) || []
      }));
  }
  return enumerateFinanceSlots(range.from, range.to, grouping).map((slot) => ({
    key: slot.key,
    label: slot.label,
    items: map.get(slot.key) || []
  }));
}
