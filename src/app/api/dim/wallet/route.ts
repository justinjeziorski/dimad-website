import { NextRequest } from "next/server";
import { requireFirebaseUser } from "@/lib/auth/session";
import { DimError, jsonDimError } from "@/lib/dim/errors";
import { dimToUsdDisplay } from "@/lib/dim/money";
import { getWalletSummary } from "@/lib/dim/wallet-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireFirebaseUser(req);
    if ("error" in auth) {
      throw new DimError("UNAUTHENTICATED", "Sign in required", 401);
    }
    const summary = await getWalletSummary(auth.uid);
    return Response.json({
      ok: true,
      wallet: {
        ...summary,
        balanceUsdApprox: dimToUsdDisplay(summary.balance),
        lifetimeRedeemed: summary.lifetimeSpent
      }
    });
  } catch (err) {
    return jsonDimError(err);
  }
}
