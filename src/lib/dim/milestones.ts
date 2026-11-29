import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { earningTierKey, getTier, loadDimConfig } from "@/lib/dim/config";
import {
  dimClockStateRef,
  dimMembershipRef,
  dimWalletRef,
  milestoneClaimRef
} from "@/lib/dim/paths";
import type { MembershipDoc } from "@/lib/dim/types";
import { creditDim } from "@/lib/dim/wallet-service";

export type MilestoneProgress = {
  activeDaysCount: number;
  milestones: Array<{
    milestoneKey: string;
    activeDaysRequired: number;
    dimAmount: number;
    enabled: boolean;
    claimed: boolean;
    awardedDim: number | null;
  }>;
  nextMilestone: {
    milestoneKey: string;
    activeDaysRequired: number;
    dimAmount: number;
    daysRemaining: number;
  } | null;
};

function defaultMembership(data: FirebaseFirestore.DocumentData | undefined): MembershipDoc {
  if (!data) {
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
  return data as MembershipDoc;
}

export async function getMilestoneProgress(userId: string): Promise<MilestoneProgress> {
  const db = getAdminDb();
  const config = await loadDimConfig();
  const clockSnap = await dimClockStateRef(db, userId).get();
  const activeDaysCount = Number(clockSnap.data()?.activeDaysCount) || 0;

  const milestones = await Promise.all(
    config.milestones.map(async (m) => {
      const claimSnap = await milestoneClaimRef(db, userId, m.milestoneKey).get();
      const claim = claimSnap.data();
      return {
        milestoneKey: m.milestoneKey,
        activeDaysRequired: m.activeDaysRequired,
        dimAmount: m.dimAmount,
        enabled: m.enabled,
        claimed: claimSnap.exists,
        awardedDim: claimSnap.exists ? Number(claim?.awardedDim) || 0 : null
      };
    })
  );

  const next = config.milestones.find(
    (m) => m.enabled && !milestones.find((x) => x.milestoneKey === m.milestoneKey)?.claimed
  );
  const nextMilestone = next
    ? {
        milestoneKey: next.milestoneKey,
        activeDaysRequired: next.activeDaysRequired,
        dimAmount: next.dimAmount,
        daysRemaining: Math.max(0, next.activeDaysRequired - activeDaysCount)
      }
    : null;

  return { activeDaysCount, milestones, nextMilestone };
}

/** Award enabled milestones when active-day count and wallet room allow (fixed DIM, no multiplier). */
export async function evaluateMilestones(userId: string): Promise<{ awarded: string[] }> {
  const db = getAdminDb();
  const config = await loadDimConfig();
  const [clockSnap, walletSnap, membershipSnap] = await Promise.all([
    dimClockStateRef(db, userId).get(),
    dimWalletRef(db, userId).get(),
    dimMembershipRef(db, userId).get()
  ]);

  const activeDaysCount = Number(clockSnap.data()?.activeDaysCount) || 0;
  const balance = Number(walletSnap.data()?.dimBalance) || 0;
  const membership = defaultMembership(membershipSnap.data());
  const earnKey = earningTierKey(config, String(membership.tierKey || "free"), membership.status);
  const walletLimit = getTier(config, earnKey).walletLimit;

  const awarded: string[] = [];
  let runningBalance = balance;

  for (const m of config.milestones) {
    if (!m.enabled) continue;
    if (m.activeDaysRequired > activeDaysCount) break;

    const claimRef = milestoneClaimRef(db, userId, m.milestoneKey);
    const claimSnap = await claimRef.get();
    if (claimSnap.exists) continue;

    const room = Math.max(0, walletLimit - runningBalance);
    if (room < m.dimAmount) continue;

    const idempotencyKey = `milestone:${userId}:${m.milestoneKey}`;
    const result = await creditDim({
      userId,
      amount: m.dimAmount,
      type: "MILESTONE",
      idempotencyKey,
      reason: `${m.activeDaysRequired} active days milestone`,
      referenceType: "milestone",
      referenceId: m.milestoneKey,
      metadata: { activeDaysRequired: m.activeDaysRequired }
    });

    if (result.amount < m.dimAmount && !result.idempotentReplay) {
      continue;
    }

    if (!claimSnap.exists) {
      await claimRef.set({
        claimedAt: FieldValue.serverTimestamp(),
        awardedDim: result.amount,
        idempotencyKey
      });
    }
    runningBalance += result.amount;
    awarded.push(m.milestoneKey);
  }

  return { awarded };
}