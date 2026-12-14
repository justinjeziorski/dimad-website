import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { creditDim, getWalletSummary } from "@/lib/dim/wallet-service";
import { getAdminDb } from "@/lib/firebase/admin";
import { needsWelcomeOnboarding, profileFromFirestore } from "@/lib/users/parse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WELCOME_BONUS_DIM = 1000;

export async function POST(req: NextRequest) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) {
      throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
    }

    const snap = await getAdminDb().collection("users").doc(auth.uid).get();
    if (!snap.exists) {
      throw new DimError("INVALID_AMOUNT", "Create your account profile before claiming welcome DIM.", 400);
    }
    const profile = profileFromFirestore(auth.uid, snap.data() as Record<string, unknown>);
    if (!profile.onboarding?.completedAt) {
      throw new DimError("INVALID_AMOUNT", "Finish account setup before claiming welcome DIM.", 400);
    }

    const result = await creditDim({
      userId: auth.uid,
      amount: WELCOME_BONUS_DIM,
      type: "DEPOSIT",
      idempotencyKey: `welcome-bonus:${auth.uid}`,
      reason: "New member welcome bonus",
      referenceType: "membership_welcome",
      referenceId: auth.uid,
      actor: "system",
      bypassWalletLimit: true,
      metadata: { source: "onboarding_welcome" }
    });

    const wallet = await getWalletSummary(auth.uid);
    return Response.json({
      ok: true,
      granted: result.amount,
      balanceBefore: result.balanceBefore,
      balanceAfter: result.balanceAfter,
      idempotentReplay: result.idempotentReplay === true,
      needsWelcome: needsWelcomeOnboarding(profile),
      wallet: {
        balance: wallet.balance,
        lifetimeEarned: wallet.lifetimeEarned
      }
    });
  } catch (err) {
    return jsonDimError(err);
  }
}
