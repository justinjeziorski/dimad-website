import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  canSpendStatus,
  earningTierKey,
  getTier,
  hourlyRate,
  loadDimConfig
} from "@/lib/dim/config";
import { DimError } from "@/lib/dim/errors";
import { assertSafeInt } from "@/lib/dim/money";
import {
  dimMembershipRef,
  dimTxnRef,
  dimWalletRef
} from "@/lib/dim/paths";
import type { LedgerResult, LedgerType, MembershipDoc, WalletSummary } from "@/lib/dim/types";

function validateIdempotencyKey(key: string) {
  if (typeof key !== "string" || key.length < 1 || key.length > 200 || key.includes("/")) {
    throw new DimError("INVALID_IDEMPOTENCY_KEY", "Idempotency key must be 1–200 chars with no /");
  }
}

function validateReason(reason: string) {
  if (typeof reason !== "string" || !reason.trim()) {
    throw new DimError("INVALID_AMOUNT", "Reason is required");
  }
}

type CreditArgs = {
  userId: string;
  amount: number;
  type: Extract<LedgerType, "DEPOSIT" | "CLOCK_IN" | "MILESTONE">;
  idempotencyKey: string;
  reason: string;
  referenceType?: string | null;
  referenceId?: string | null;
  metadata?: Record<string, unknown>;
  actor?: string;
  bypassWalletLimit?: boolean;
};

type SpendArgs = {
  userId: string;
  amount: number;
  reason: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
};

type ReverseArgs = {
  userId: string;
  amount: number;
  idempotencyKey: string;
  reason: string;
  referenceId?: string | null;
  metadata?: Record<string, unknown>;
};

type AdjustArgs = {
  userId: string;
  amount: number;
  reason: string;
  adminUid: string;
  idempotencyKey: string;
};

async function readMembership(
  tx: FirebaseFirestore.Transaction,
  uid: string
): Promise<MembershipDoc> {
  const db = getAdminDb();
  const snap = await tx.get(dimMembershipRef(db, uid));
  if (!snap.exists) {
    return {
      tierKey: "free",
      status: "none",
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      freezeStartedAt: null,
      freezeEndsAt: null,
      updatedAt: null
    };
  }
  return snap.data() as MembershipDoc;
}

function emptyWallet() {
  return { dimBalance: 0, lifetimeEarned: 0, lifetimeSpent: 0 };
}

function walletNoticeFor(
  tierKey: string,
  percentFull: number,
  warnPct: number
): string | null {
  if (percentFull < warnPct) return null;
  const full = percentFull >= 100;
  const prefix = full ? "Your DIM wallet is full." : "Your DIM wallet is almost full.";
  if (tierKey === "free" || tierKey === "launch") {
    return `${prefix} Upgrade to Premium for more wallet storage, or spend your current DIM.`;
  }
  if (tierKey === "premium") {
    return `${prefix} Upgrade to Sovereign for more wallet storage, or spend your current DIM.`;
  }
  return `${prefix} Spend your current DIM or contact admin@dimad.co for assistance.`;
}

function resultFromLedger(data: FirebaseFirestore.DocumentData, key: string): LedgerResult {
  return {
    idempotencyKey: key,
    type: data.type as LedgerType,
    amount: Number(data.amount) || 0,
    requestedAmount: Number(data.requestedAmount) || 0,
    forfeitedAmount: Number(data.forfeitedAmount) || 0,
    shortfallAmount: Number(data.shortfallAmount) || 0,
    balanceBefore: Number(data.balanceBefore) || 0,
    balanceAfter: Number(data.balanceAfter) || 0,
    reason: String(data.reason || ""),
    idempotentReplay: true
  };
}

/** Only this module may write wallet balances or create ledger docs. */
export async function creditDim(args: CreditArgs): Promise<LedgerResult> {
  assertSafeInt(args.amount, "amount");
  if (args.amount <= 0) throw new DimError("INVALID_AMOUNT", "Credit amount must be > 0");
  validateIdempotencyKey(args.idempotencyKey);
  validateReason(args.reason);

  const db = getAdminDb();
  const config = await loadDimConfig();

  return db.runTransaction(async (tx) => {
    const ledgerRef = dimTxnRef(db, args.userId, args.idempotencyKey);
    const walletRef = dimWalletRef(db, args.userId);
    const [ledgerSnap, walletSnap] = await Promise.all([
      tx.get(ledgerRef),
      tx.get(walletRef)
    ]);
    if (ledgerSnap.exists) return resultFromLedger(ledgerSnap.data()!, args.idempotencyKey);

    const membership = await readMembership(tx, args.userId);
    const earnKey = earningTierKey(config, String(membership.tierKey || "free"), membership.status);
    const earnTier = getTier(config, earnKey);
    const wallet = walletSnap.exists ? (walletSnap.data() as { dimBalance: number; lifetimeEarned: number; lifetimeSpent: number }) : emptyWallet();
    const balanceBefore = Number(wallet.dimBalance) || 0;
    const limit = earnTier.walletLimit;
    const bypass =
      args.bypassWalletLimit === true ||
      (args.type === "DEPOSIT" && config.economy.depositsBypassWalletLimit);
    const room = bypass ? args.amount : Math.max(0, limit - balanceBefore);
    const applied = Math.min(args.amount, room);
    const forfeited = args.amount - applied;
    const balanceAfter = balanceBefore + applied;

    const payload = {
      type: args.type,
      amount: applied,
      requestedAmount: args.amount,
      forfeitedAmount: forfeited,
      shortfallAmount: 0,
      balanceBefore,
      balanceAfter,
      reason: args.reason.trim(),
      referenceType: args.referenceType ?? null,
      referenceId: args.referenceId ?? null,
      metadata: args.metadata ?? {},
      actor: args.actor ?? "system",
      createdAt: FieldValue.serverTimestamp()
    };

    tx.create(ledgerRef, payload);
    tx.set(
      walletRef,
      {
        dimBalance: balanceAfter,
        lifetimeEarned: (Number(wallet.lifetimeEarned) || 0) + applied,
        lifetimeSpent: Number(wallet.lifetimeSpent) || 0,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    return {
      idempotencyKey: args.idempotencyKey,
      type: args.type,
      amount: applied,
      requestedAmount: args.amount,
      forfeitedAmount: forfeited,
      shortfallAmount: 0,
      balanceBefore,
      balanceAfter,
      reason: args.reason.trim()
    };
  });
}

export async function spendDim(args: SpendArgs): Promise<LedgerResult> {
  assertSafeInt(args.amount, "amount");
  if (args.amount <= 0) throw new DimError("INVALID_AMOUNT", "Spend amount must be > 0");
  validateIdempotencyKey(args.idempotencyKey);
  validateReason(args.reason);

  const db = getAdminDb();
  const config = await loadDimConfig();

  return db.runTransaction(async (tx) => {
    const ledgerRef = dimTxnRef(db, args.userId, args.idempotencyKey);
    const walletRef = dimWalletRef(db, args.userId);
    const [ledgerSnap, walletSnap] = await Promise.all([tx.get(ledgerRef), tx.get(walletRef)]);
    if (ledgerSnap.exists) return resultFromLedger(ledgerSnap.data()!, args.idempotencyKey);

    const membership = await readMembership(tx, args.userId);
    if (!canSpendStatus(config, membership.status)) {
      throw new DimError("SPEND_NOT_ALLOWED", "Spending is not allowed for your membership status");
    }

    const wallet = walletSnap.exists
      ? (walletSnap.data() as { dimBalance: number; lifetimeEarned: number; lifetimeSpent: number })
      : emptyWallet();
    const balanceBefore = Number(wallet.dimBalance) || 0;
    if (balanceBefore < args.amount) {
      throw new DimError("INSUFFICIENT_BALANCE", "Insufficient DIM balance");
    }
    const balanceAfter = balanceBefore - args.amount;

    tx.create(ledgerRef, {
      type: "SPEND",
      amount: -args.amount,
      requestedAmount: args.amount,
      forfeitedAmount: 0,
      shortfallAmount: 0,
      balanceBefore,
      balanceAfter,
      reason: args.reason.trim(),
      referenceType: "redemption",
      referenceId: null,
      metadata: args.metadata ?? {},
      actor: `user:${args.userId}`,
      createdAt: FieldValue.serverTimestamp()
    });
    tx.set(
      walletRef,
      {
        dimBalance: balanceAfter,
        lifetimeEarned: Number(wallet.lifetimeEarned) || 0,
        lifetimeSpent: (Number(wallet.lifetimeSpent) || 0) + args.amount,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    return {
      idempotencyKey: args.idempotencyKey,
      type: "SPEND",
      amount: -args.amount,
      requestedAmount: args.amount,
      forfeitedAmount: 0,
      shortfallAmount: 0,
      balanceBefore,
      balanceAfter,
      reason: args.reason.trim()
    };
  });
}

export async function reverseDim(args: ReverseArgs): Promise<LedgerResult> {
  assertSafeInt(args.amount, "amount");
  if (args.amount <= 0) throw new DimError("INVALID_AMOUNT", "Reverse amount must be > 0");
  validateIdempotencyKey(args.idempotencyKey);
  validateReason(args.reason);

  const db = getAdminDb();

  return db.runTransaction(async (tx) => {
    const ledgerRef = dimTxnRef(db, args.userId, args.idempotencyKey);
    const walletRef = dimWalletRef(db, args.userId);
    const [ledgerSnap, walletSnap] = await Promise.all([tx.get(ledgerRef), tx.get(walletRef)]);
    if (ledgerSnap.exists) return resultFromLedger(ledgerSnap.data()!, args.idempotencyKey);

    const wallet = walletSnap.exists
      ? (walletSnap.data() as { dimBalance: number; lifetimeEarned: number; lifetimeSpent: number })
      : emptyWallet();
    const balanceBefore = Number(wallet.dimBalance) || 0;
    const applied = Math.min(args.amount, balanceBefore);
    const shortfall = args.amount - applied;
    const balanceAfter = balanceBefore - applied;
    const lifetimeEarned = Math.max(0, (Number(wallet.lifetimeEarned) || 0) - applied);

    tx.create(ledgerRef, {
      type: "REVERSAL",
      amount: -applied,
      requestedAmount: args.amount,
      forfeitedAmount: 0,
      shortfallAmount: shortfall,
      balanceBefore,
      balanceAfter,
      reason: args.reason.trim(),
      referenceType: "reversal",
      referenceId: args.referenceId ?? null,
      metadata: args.metadata ?? {},
      actor: "system",
      createdAt: FieldValue.serverTimestamp()
    });
    tx.set(
      walletRef,
      {
        dimBalance: balanceAfter,
        lifetimeEarned,
        lifetimeSpent: Number(wallet.lifetimeSpent) || 0,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    return {
      idempotencyKey: args.idempotencyKey,
      type: "REVERSAL",
      amount: -applied,
      requestedAmount: args.amount,
      forfeitedAmount: 0,
      shortfallAmount: shortfall,
      balanceBefore,
      balanceAfter,
      reason: args.reason.trim()
    };
  });
}

export async function adjustDim(args: AdjustArgs): Promise<LedgerResult> {
  assertSafeInt(args.amount, "amount");
  if (args.amount === 0) throw new DimError("INVALID_AMOUNT", "Adjustment must be non-zero");
  validateIdempotencyKey(args.idempotencyKey);
  validateReason(args.reason);

  const db = getAdminDb();
  const config = await loadDimConfig();

  return db.runTransaction(async (tx) => {
    const ledgerRef = dimTxnRef(db, args.userId, args.idempotencyKey);
    const walletRef = dimWalletRef(db, args.userId);
    const [ledgerSnap, walletSnap] = await Promise.all([tx.get(ledgerRef), tx.get(walletRef)]);
    if (ledgerSnap.exists) return resultFromLedger(ledgerSnap.data()!, args.idempotencyKey);

    const membership = await readMembership(tx, args.userId);
    const earnKey = earningTierKey(config, String(membership.tierKey || "free"), membership.status);
    const earnTier = getTier(config, earnKey);
    const wallet = walletSnap.exists
      ? (walletSnap.data() as { dimBalance: number; lifetimeEarned: number; lifetimeSpent: number })
      : emptyWallet();
    const balanceBefore = Number(wallet.dimBalance) || 0;

    let applied = args.amount;
    let forfeited = 0;
    if (args.amount > 0) {
      const room = Math.max(0, earnTier.walletLimit - balanceBefore);
      applied = Math.min(args.amount, room);
      forfeited = args.amount - applied;
    } else {
      applied = -Math.min(Math.abs(args.amount), balanceBefore);
    }
    const balanceAfter = balanceBefore + applied;

    tx.create(ledgerRef, {
      type: "ADJUSTMENT",
      amount: applied,
      requestedAmount: args.amount,
      forfeitedAmount: forfeited,
      shortfallAmount: args.amount < 0 ? Math.abs(args.amount) + applied : 0,
      balanceBefore,
      balanceAfter,
      reason: args.reason.trim(),
      referenceType: "admin",
      referenceId: args.adminUid,
      metadata: {},
      actor: `admin:${args.adminUid}`,
      createdAt: FieldValue.serverTimestamp()
    });
    tx.set(
      walletRef,
      {
        dimBalance: balanceAfter,
        lifetimeEarned: Number(wallet.lifetimeEarned) || 0,
        lifetimeSpent: Number(wallet.lifetimeSpent) || 0,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    return {
      idempotencyKey: args.idempotencyKey,
      type: "ADJUSTMENT",
      amount: applied,
      requestedAmount: args.amount,
      forfeitedAmount: forfeited,
      shortfallAmount: args.amount < 0 ? Math.abs(args.amount) + applied : 0,
      balanceBefore,
      balanceAfter,
      reason: args.reason.trim()
    };
  });
}

export async function getWalletSummary(userId: string): Promise<WalletSummary> {
  const db = getAdminDb();
  const config = await loadDimConfig();
  const [walletSnap, membershipSnap, txnSnap] = await Promise.all([
    dimWalletRef(db, userId).get(),
    dimMembershipRef(db, userId).get(),
    db
      .collection("users")
      .doc(userId)
      .collection("dimTransactions")
      .orderBy("createdAt", "desc")
      .limit(20)
      .get()
  ]);

  const membership = (membershipSnap.data() || {
    tierKey: "free",
    status: "none"
  }) as MembershipDoc;

  const balance = Number(walletSnap.data()?.dimBalance) || 0;
  const lifetimeEarned = Number(walletSnap.data()?.lifetimeEarned) || 0;
  const lifetimeSpent = Number(walletSnap.data()?.lifetimeSpent) || 0;
  const planTier = getTier(config, String(membership.tierKey || "free"));
  const earnKey = earningTierKey(config, String(membership.tierKey || "free"), membership.status);
  const earnTier = getTier(config, earnKey);
  const walletLimit = earnTier.walletLimit;
  const percentFull = walletLimit > 0 ? Math.min(100, Math.floor((balance * 100) / walletLimit)) : 0;

  return {
    balance,
    lifetimeEarned,
    lifetimeSpent,
    tierKey: planTier.tierKey,
    tierLabel: planTier.label,
    multiplier: planTier.multiplier,
    hourlyRate: hourlyRate(config, earnKey),
    monthlyDeposit: planTier.monthlyDeposit,
    walletLimit,
    percentFull,
    canSpend: canSpendStatus(config, membership.status),
    status: membership.status || "none",
    walletNotice: walletNoticeFor(planTier.tierKey, percentFull, config.economy.walletWarnThresholdPct),
    recentTransactions: txnSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
  };
}
