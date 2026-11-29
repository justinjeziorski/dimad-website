import { NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireDimAdmin } from "@/lib/dim/admin-auth";
import { jsonDimError } from "@/lib/dim/errors";
import { dimWalletRef, dimMembershipRef } from "@/lib/dim/paths";
import { getAuthUserByEmail, getAuthUserByUid } from "@/lib/firebase/auth-admin-rest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireDimAdmin(req);
    const q = (req.nextUrl.searchParams.get("query") || "").trim();
    if (!q) return Response.json({ ok: true, users: [] });

    let uid = q;
    let email: string | null = null;

    if (q.includes("@")) {
      const user = await getAuthUserByEmail(q);
      if (!user?.localId) return Response.json({ ok: true, users: [] });
      uid = user.localId;
      email = user.email || q;
    } else {
      const user = await getAuthUserByUid(uid).catch(() => null);
      email = user?.email || null;
    }

    const db = getAdminDb();
    const [wallet, membership] = await Promise.all([
      dimWalletRef(db, uid).get(),
      dimMembershipRef(db, uid).get()
    ]);

    return Response.json({
      ok: true,
      users: [
        {
          uid,
          email,
          wallet: wallet.data() || null,
          membership: membership.data() || null
        }
      ]
    });
  } catch (err) {
    return jsonDimError(err);
  }
}
