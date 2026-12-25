/**
 * Membership plans for dimad.
 * Trial unlocks the same tools as Premium with a shorter usage budget.
 * Tune trial limits before the no-card trial is public — search for TODO(justin).
 */

const GB = 1024 * 1024 * 1024;

export const PLAN_ORDER = ["trial", "launch", "premium", "sovereign"] as const;

export type PlanTier = (typeof PLAN_ORDER)[number];

export interface PlanFeatures {
  dashboard: boolean;
  inbox: boolean;
  calendar: boolean;
  dimDrive: boolean;
  notepad: boolean;
  dimadAi: boolean;
  revenue: boolean;
  growth: boolean;
  billing: boolean;
  markets: boolean;
  accountability: boolean;
  tasks: boolean;
  writeSpace: boolean;
  designSuite: boolean;
  creatorPipeline: boolean;
  contentScheduler: boolean;
  mediaVault: boolean;
  cityResearch: boolean;
  concierge: boolean;
  maps: boolean;
  travelGuides: boolean;
  languageKit: boolean;
  travelToolbox: boolean;
  integrations: boolean;
  prioritySupport: boolean;
  conciergePriority: boolean;
  travelPerks: boolean;
}

export const FEATURE_LABELS: Record<keyof PlanFeatures, string> = {
  dashboard: "Dashboard",
  inbox: "Inbox",
  calendar: "Calendar",
  dimDrive: "dimDrive",
  notepad: "dimPad",
  dimadAi: "dimad AI",
  revenue: "Revenue",
  growth: "Growth",
  billing: "Billing",
  markets: "Financial markets",
  accountability: "Accountability",
  tasks: "Task manager",
  writeSpace: "WriteSpace",
  designSuite: "Design suite",
  creatorPipeline: "Creator pipeline",
  contentScheduler: "Content scheduler",
  mediaVault: "Asset & media vault",
  cityResearch: "Your City",
  concierge: "dimad Concierge",
  maps: "Digital maps",
  travelGuides: "Travel guides",
  languageKit: "Language kit",
  travelToolbox: "Travel toolbox",
  integrations: "Integrations",
  prioritySupport: "Priority support",
  conciergePriority: "Priority concierge",
  travelPerks: "Travel perks & member deals"
};

/** Numeric ceilings stored on the plan. usage.aiRequests and usage.storageBytes count against these. */
export interface PlanLimits {
  /**
   * AI request cap for the plan window.
   * This is the credit meter (aiCreditsUsed / aiRequests).
   * Trial window is 7 days. Paid plans reset with the billing period.
   */
  aiRequests: number;
  /** Storage ceiling in bytes. This is a level, not a monthly allowance. */
  storageBytes: number;
}

export interface PlanDefinition {
  key: PlanTier;
  name: string;
  price: string;
  features: PlanFeatures;
  limits: PlanLimits;
}

const PREMIUM_FEATURES: PlanFeatures = {
  dashboard: true,
  inbox: true,
  calendar: true,
  dimDrive: true,
  notepad: true,
  dimadAi: true,
  revenue: true,
  growth: true,
  billing: true,
  markets: true,
  accountability: true,
  tasks: true,
  writeSpace: true,
  designSuite: true,
  creatorPipeline: true,
  contentScheduler: true,
  mediaVault: true,
  cityResearch: true,
  concierge: true,
  maps: true,
  travelGuides: true,
  languageKit: true,
  travelToolbox: true,
  integrations: true,
  prioritySupport: false,
  conciergePriority: false,
  travelPerks: false
};

const LAUNCH_FEATURES: PlanFeatures = {
  dashboard: true,
  inbox: true,
  calendar: true,
  dimDrive: false,
  notepad: true,
  dimadAi: true,
  revenue: true,
  growth: false,
  billing: true,
  markets: false,
  accountability: true,
  tasks: true,
  writeSpace: false,
  designSuite: false,
  creatorPipeline: false,
  contentScheduler: false,
  mediaVault: false,
  cityResearch: false,
  concierge: false,
  maps: false,
  travelGuides: false,
  languageKit: false,
  travelToolbox: false,
  integrations: false,
  prioritySupport: false,
  conciergePriority: false,
  travelPerks: false
};

/** Premium monthly quota. Trial percentages below are calculated from these numbers. */
const PREMIUM_AI_REQUESTS = 2_000;
const PREMIUM_STORAGE_BYTES = 5 * GB;

export const PLANS: Record<PlanTier, PlanDefinition> = {
  trial: {
    key: "trial",
    name: "7-Day Premium Free Trial",
    price: "$0 for 7 days (No credit card)",
    features: { ...PREMIUM_FEATURES },
    limits: {
      // TODO(justin): trial limits are ~18% of the Premium monthly quota (inside the 15–20% band).
      // Tune aiRequests and storageBytes before launch so a 7-day no-card trial cannot burn a full month of API spend.
      aiRequests: Math.round(PREMIUM_AI_REQUESTS * 0.18),
      storageBytes: Math.round(PREMIUM_STORAGE_BYTES * 0.18)
    }
  },
  launch: {
    key: "launch",
    name: "Launch",
    price: "$9/mo",
    features: LAUNCH_FEATURES,
    limits: {
      aiRequests: 500,
      storageBytes: 2 * GB
    }
  },
  premium: {
    key: "premium",
    name: "Premium",
    price: "$39/mo",
    features: { ...PREMIUM_FEATURES },
    limits: {
      aiRequests: PREMIUM_AI_REQUESTS,
      storageBytes: PREMIUM_STORAGE_BYTES
    }
  },
  sovereign: {
    key: "sovereign",
    name: "Sovereign",
    price: "$199/mo",
    features: {
      ...PREMIUM_FEATURES,
      prioritySupport: true,
      conciergePriority: true,
      travelPerks: true
    },
    limits: {
      aiRequests: 20_000,
      storageBytes: 100 * GB
    }
  }
};

export function isPlanTier(value: unknown): value is PlanTier {
  return value === "trial" || value === "launch" || value === "premium" || value === "sovereign";
}

export function isPaidPlan(value: unknown): value is "launch" | "premium" | "sovereign" {
  return value === "launch" || value === "premium" || value === "sovereign";
}

export function getPlan(tier: PlanTier): PlanDefinition {
  return PLANS[tier];
}

export function planAllows(tier: PlanTier | null | undefined, feature: keyof PlanFeatures): boolean {
  if (!tier) return true;
  return PLANS[tier].features[feature];
}

if (process.env.NODE_ENV !== "production") {
  const featureKeys = Object.keys(PREMIUM_FEATURES) as (keyof PlanFeatures)[];
  for (const key of featureKeys) {
    if (PLANS.trial.features[key] !== PLANS.premium.features[key]) {
      throw new Error(`Trial feature "${key}" must match Premium`);
    }
  }
}
