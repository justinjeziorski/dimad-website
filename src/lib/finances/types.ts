import type { LedgerSource, UnifiedTransaction } from "@/lib/revenue/types";

export type { UnifiedTransaction, LedgerSource };

export type FinancePrimaryMetric =
  | "gross_revenue"
  | "net_profit"
  | "operating_expenses"
  | "burn_rate"
  | "runway";

export type FinanceGrouping = "daily" | "weekly" | "monthly" | "quarterly";

export type LedgerPartition = {
  grossRevenue: UnifiedTransaction[];
  cogs: UnifiedTransaction[];
  opex: UnifiedTransaction[];
  recurringMrr: UnifiedTransaction[];
  oneTimeSales: UnifiedTransaction[];
  fees: number;
  grossRevenueTotal: number;
  cogsTotal: number;
  opexTotal: number;
  netProfit: number;
  mrrTotal: number;
  oneTimeTotal: number;
};

export type ExecutiveBriefing = {
  title: string;
  bullets: [string, string, string];
  generatedAt: string;
};

export type ChartRangePreset = "7D" | "30D" | "90D" | "12M";

export type ChartBucket = "daily" | "weekly" | "monthly";

/** One Revenue vs Expenses view. Amounts are already converted into `currency`. */
export type ChartViewState = {
  range: ChartRangePreset;
  grouping: ChartBucket;
  sources: LedgerSource[];
  /** Display currency. Other currencies are converted into this via Frankfurter. */
  currency: string;
  /** "all" or an expense category label. */
  category: string;
  showNet: boolean;
};

export type CashPoint = {
  key: string;
  label: string;
  revenue: number;
  expenses: number;
  net: number;
  items: UnifiedTransaction[];
};

export type FinanceExportPayload = {
  periodLabel: string;
  kpis: {
    grossRevenue: number;
    netRevenue: number;
    totalExpenses: number;
    netProfit: number;
    marginPct: number;
    mrr: number;
    oneTimeRevenue: number;
    monthlyRecurringBurn: number;
  };
  partition: LedgerPartition;
  ledger: UnifiedTransaction[];
  briefing: ExecutiveBriefing;
  chartSeries?: Array<Record<string, string | number>>;
};
