import { NextRequest } from "next/server";
import { getAuth } from "firebase-admin/auth";
import { getAdminApp, getAdminDb } from "@/lib/firebase/admin";
import { requireDimAdmin } from "@/lib/dim/admin-auth";
import { jsonDimError } from "@/lib/dim/errors";
import { dimWalletRef, dimMembershipRef } from "@/lib/dim/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireDimAdmin(req);
    const q = (req.nextUrl.searchParams.get("query") || "").trim();
    if (!q) return Response.json({ ok: true, users: [] });

    let uid = q;
    if (q.includes("@")) {
      try {
        const user = await getAuth(getAdminApp()).getUserByEmail(q);
        uid = user.uid;
      } catch {
        return Response.json({ ok: true, users: [] });
      }
    }

    const db = getAdminDb();
    const [wallet, membership, authUser] = await Promise.all([
      dimWalletRef(db, uid).get(),
      dimMembershipRef(db, uid).get(),
      getAuth(getAdminApp()).getUser(uid).catch(() => null)
    ]);

    return Response.json({
      ok: true,
      users: [
        {
          uid,
          email: authUser?.email || null,
          wallet: wallet.data() || null,
          membership: membership.data() || null
        }
      ]
    });
  } catch (err) {
    return jsonDimError(err);
  }
}
