/**
 * Typed defaults for the dimad Points (DIM) economy.
 * Seeded into Firestore by scripts/seed-dim-config.ts.
 * Edit HERE to change pricing, rates, caps, and milestones — then re-seed.
 */

export const DIM_CURRENCY = {
  longName: "dimad Points",
  shortName: "DIM"
} as const;

/** $1.00 USD = 1,600 DIM → 1 cent = 16 DIM */
export const DIM_PER_USD = 1600;

export type UpgradeDepositMode = "full" | "difference" | "prorated" | "none";

export type MembershipStatus =
  | "none"
  | "trialing"
  | "active"
  | "canceling"
  | "past_due"
  | "frozen";

export type DimTierKey = "free" | "launch" | "premium" | "sovereign";

export interface DimEconomyConfig {
  dimPerUsd: number;
  baseDimPerHour: number;
  maxClockSecondsPerDay: number;
  inactivityWindowSeconds: number;
  focusPingMinIntervalSeconds: number;
  activeDayMinSeconds: number;
  clockRateLimit: { maxActions: number; windowSeconds: number };
  walletWarnThresholdPct: number;
  maxFreezeMonths: number;
  upgradeDepositMode: UpgradeDepositMode;
  depositsBypassWalletLimit: boolean;
  cancellationDataRetentionDays: number;
  /** Status → earning tier + spend permission */
  statusRules: Record<
    MembershipStatus,
    { earnAs: "free" | "membership"; canSpend: boolean }
  >;
}

export interface DimTierDefaults {
  tierKey: DimTierKey;
  label: string;
  rank: number;
  /** Integer cents */
  priceUsdCents: number;
  multiplier: number;
  monthlyDeposit: number;
  walletLimit: number;
  stripePriceId: string | null;
}

export interface DimMilestoneDefaults {
  milestoneKey: string;
  activeDaysRequired: number;
  dimAmount: number;
  enabled: boolean;
}

export const DEFAULT_ECONOMY: DimEconomyConfig = {
  dimPerUsd: DIM_PER_USD,
  baseDimPerHour: 4,
  maxClockSecondsPerDay: 57_600, // 16 hours
  inactivityWindowSeconds: 3_600,
  focusPingMinIntervalSeconds: 30,
  activeDayMinSeconds: 300,
  clockRateLimit: { maxActions: 8, windowSeconds: 60 },
  walletWarnThresholdPct: 90,
  maxFreezeMonths: 3,
  upgradeDepositMode: "full",
  depositsBypassWalletLimit: false,
  cancellationDataRetentionDays: 0,
  statusRules: {
    none: { earnAs: "free", canSpend: false },
    trialing: { earnAs: "membership", canSpend: false },
    active: { earnAs: "membership", canSpend: true },
    canceling: { earnAs: "membership", canSpend: true },
    past_due: { earnAs: "free", canSpend: false },
    frozen: { earnAs: "free", canSpend: false }
  }
};

export const DEFAULT_TIERS: DimTierDefaults[] = [
  {
    tierKey: "free",
    label: "Free (no plan)",
    rank: 0,
    priceUsdCents: 0,
    multiplier: 1,
    monthlyDeposit: 0,
    walletLimit: 100_000,
    stripePriceId: null
  },
  {
    tierKey: "launch",
    label: "Launch",
    rank: 1,
    priceUsdCents: 900, // $9
    multiplier: 1,
    monthlyDeposit: 1_000,
    walletLimit: 100_000,
    stripePriceId: null
  },
  {
    tierKey: "premium",
    label: "Premium",
    rank: 2,
    priceUsdCents: 3_900, // $39
    multiplier: 3,
    monthlyDeposit: 10_000,
    walletLimit: 500_000,
    stripePriceId: null
  },
  {
    tierKey: "sovereign",
    label: "Sovereign",
    rank: 3,
    priceUsdCents: 19_900, // $199
    multiplier: 10,
    monthlyDeposit: 30_000,
    walletLimit: 1_000_000,
    stripePriceId: null
  }
];

export const DEFAULT_MILESTONES: DimMilestoneDefaults[] = [
  { milestoneKey: "days_10", activeDaysRequired: 10, dimAmount: 1_000, enabled: true },
  { milestoneKey: "days_30", activeDaysRequired: 30, dimAmount: 2_000, enabled: true },
  { milestoneKey: "days_50", activeDaysRequired: 50, dimAmount: 3_000, enabled: true },
  { milestoneKey: "days_75", activeDaysRequired: 75, dimAmount: 4_000, enabled: true },
  { milestoneKey: "days_100", activeDaysRequired: 100, dimAmount: 5_000, enabled: true },
  { milestoneKey: "days_125", activeDaysRequired: 125, dimAmount: 6_000, enabled: true },
  { milestoneKey: "days_150", activeDaysRequired: 150, dimAmount: 7_000, enabled: true },
  { milestoneKey: "days_180", activeDaysRequired: 180, dimAmount: 8_000, enabled: true },
  { milestoneKey: "days_200", activeDaysRequired: 200, dimAmount: 9_000, enabled: true },
  { milestoneKey: "days_250", activeDaysRequired: 250, dimAmount: 10_000, enabled: true },
  { milestoneKey: "days_300", activeDaysRequired: 300, dimAmount: 11_000, enabled: true },
  { milestoneKey: "days_365", activeDaysRequired: 365, dimAmount: 12_000, enabled: true }
];

/** Derived hourly rate — never store separately. */
export function hourlyRateForTier(
  tier: Pick<DimTierDefaults, "multiplier">,
  baseDimPerHour = DEFAULT_ECONOMY.baseDimPerHour
): number {
  return baseDimPerHour * tier.multiplier;
}

export function tierByKey(key: string): DimTierDefaults {
  return DEFAULT_TIERS.find((t) => t.tierKey === key) ?? DEFAULT_TIERS[0]!;
}
