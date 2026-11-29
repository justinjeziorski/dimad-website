import type { DimTierKey, MembershipStatus } from "@/config/dim-defaults";

export type LedgerType =
  | "DEPOSIT"
  | "CLOCK_IN"
  | "MILESTONE"
  | "SPEND"
  | "REVERSAL"
  | "ADJUSTMENT"
  | "REFUND";

export interface WalletDoc {
  dimBalance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  updatedAt: FirebaseFirestore.Timestamp | Date | null;
}

export interface MembershipDoc {
  tierKey: DimTierKey | string;
  status: MembershipStatus;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  freezeStartedAt: string | null;
  freezeEndsAt: string | null;
  updatedAt: FirebaseFirestore.Timestamp | Date | null;
}

export interface ClockStateDoc {
  activeSessionId: string | null;
  activeDaysCount: number;
  recentActionMs: number[];
}

export interface LedgerResult {
  idempotencyKey: string;
  type: LedgerType;
  amount: number;
  requestedAmount: number;
  forfeitedAmount: number;
  shortfallAmount: number;
  balanceBefore: number;
  balanceAfter: number;
  reason: string;
  idempotentReplay?: boolean;
}

export interface WalletSummary {
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  tierKey: string;
  tierLabel: string;
  multiplier: number;
  hourlyRate: number;
  monthlyDeposit: number;
  walletLimit: number;
  percentFull: number;
  canSpend: boolean;
  status: MembershipStatus;
  walletNotice: string | null;
  recentTransactions: Array<Record<string, unknown>>;
}
