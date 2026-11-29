import { z } from "zod";
import {
  DEFAULT_ECONOMY,
  DEFAULT_MILESTONES,
  DEFAULT_TIERS,
  type DimEconomyConfig,
  type DimMilestoneDefaults,
  type DimTierDefaults
} from "@/config/dim-defaults";
import { getAdminDb } from "@/lib/firebase/admin";
import { DimError } from "@/lib/dim/errors";
import { dimMilestoneRef, dimTierRef, economyConfigRef } from "@/lib/dim/paths";

const economySchema = z.object({
  dimPerUsd: z.number().int().positive(),
  baseDimPerHour: z.number().int().nonnegative(),
  maxClockSecondsPerDay: z.number().int().positive(),
  inactivityWindowSeconds: z.number().int().positive(),
  focusPingMinIntervalSeconds: z.number().int().positive(),
  activeDayMinSeconds: z.number().int().nonnegative(),
  clockRateLimit: z.object({
    maxActions: z.number().int().positive(),
    windowSeconds: z.number().int().positive()
  }),
  walletWarnThresholdPct: z.number().int().min(1).max(100),
  maxFreezeMonths: z.number().int().positive(),
  upgradeDepositMode: z.enum(["full", "difference", "prorated", "none"]),
  depositsBypassWalletLimit: z.boolean(),
  cancellationDataRetentionDays: z.number().int().nonnegative(),
  statusRules: z.record(
    z.string(),
    z.object({
      earnAs: z.enum(["free", "membership"]),
      canSpend: z.boolean()
    })
  )
});

const tierSchema = z.object({
  tierKey: z.string().min(1),
  label: z.string().min(1),
  rank: z.number().int().nonnegative(),
  priceUsdCents: z.number().int().nonnegative(),
  multiplier: z.number().positive(),
  monthlyDeposit: z.number().int().nonnegative(),
  walletLimit: z.number().int().positive(),
  stripePriceId: z.string().nullable()
});

const milestoneSchema = z.object({
  milestoneKey: z.string().min(1),
  activeDaysRequired: z.number().int().positive(),
  dimAmount: z.number().int().positive(),
  enabled: z.boolean()
});

export type LoadedDimConfig = {
  economy: DimEconomyConfig;
  tiers: DimTierDefaults[];
  milestones: DimMilestoneDefaults[];
  loadedAt: number;
};

let cache: LoadedDimConfig | null = null;
const CACHE_MS = 60_000;

export function clearDimConfigCache() {
  cache = null;
}

export async function loadDimConfig(force = false): Promise<LoadedDimConfig> {
  if (!force && cache && Date.now() - cache.loadedAt < CACHE_MS) return cache;

  const db = getAdminDb();
  const [ecoSnap, tierSnaps, mileSnaps] = await Promise.all([
    economyConfigRef(db).get(),
    db.collection("dimTiers").get(),
    db.collection("dimMilestones").get()
  ]);

  const economyRaw = ecoSnap.exists ? ecoSnap.data() : DEFAULT_ECONOMY;
  const economyParsed = economySchema.safeParse({ ...DEFAULT_ECONOMY, ...economyRaw });
  if (!economyParsed.success) {
    throw new DimError("INVALID_CONFIG", `Invalid dimConfig/economy: ${economyParsed.error.message}`, 500);
  }

  let tiers: DimTierDefaults[] =
    tierSnaps.empty
      ? DEFAULT_TIERS
      : tierSnaps.docs.map((d) => {
          const parsed = tierSchema.safeParse(d.data());
          if (!parsed.success) {
            throw new DimError("INVALID_CONFIG", `Invalid dimTiers/${d.id}`, 500);
          }
          return parsed.data as DimTierDefaults;
        });
  tiers = [...tiers].sort((a, b) => a.rank - b.rank);

  let milestones: DimMilestoneDefaults[] =
    mileSnaps.empty
      ? DEFAULT_MILESTONES
      : mileSnaps.docs.map((d) => {
          const parsed = milestoneSchema.safeParse(d.data());
          if (!parsed.success) {
            throw new DimError("INVALID_CONFIG", `Invalid dimMilestones/${d.id}`, 500);
          }
          return parsed.data as DimMilestoneDefaults;
        });
  milestones = [...milestones].sort((a, b) => a.activeDaysRequired - b.activeDaysRequired);

  cache = {
    economy: economyParsed.data as DimEconomyConfig,
    tiers,
    milestones,
    loadedAt: Date.now()
  };
  return cache;
}

export function getTier(
  config: LoadedDimConfig,
  tierKey: string
): DimTierDefaults {
  return config.tiers.find((t) => t.tierKey === tierKey) ?? config.tiers[0]!;
}

export function hourlyRate(config: LoadedDimConfig, tierKey: string): number {
  const tier = getTier(config, tierKey);
  return config.economy.baseDimPerHour * tier.multiplier;
}

/** Resolve earning tier key from membership status + plan tier. */
export function earningTierKey(
  config: LoadedDimConfig,
  membershipTierKey: string,
  status: string
): string {
  const rule = config.economy.statusRules[status as keyof typeof config.economy.statusRules];
  if (!rule || rule.earnAs === "free") return "free";
  return membershipTierKey || "free";
}

export function canSpendStatus(config: LoadedDimConfig, status: string): boolean {
  const rule = config.economy.statusRules[status as keyof typeof config.economy.statusRules];
  return Boolean(rule?.canSpend);
}

/** Idempotent seed helpers used by scripts/seed-dim-config.ts */
export async function writeDefaultConfigDocs() {
  const db = getAdminDb();
  await economyConfigRef(db).set(DEFAULT_ECONOMY, { merge: true });
  for (const tier of DEFAULT_TIERS) {
    await dimTierRef(db, tier.tierKey).set(tier, { merge: true });
  }
  for (const m of DEFAULT_MILESTONES) {
    await dimMilestoneRef(db, m.milestoneKey).set(m, { merge: true });
  }
  clearDimConfigCache();
}
