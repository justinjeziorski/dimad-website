import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireMembershipAdmin } from "@/lib/users/admin-guard";
import { profileFromFirestore } from "@/lib/users/parse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z
  .object({
    role: z.enum(["user", "admin"]).optional(),
    planTier: z.enum(["trial", "launch", "premium", "sovereign"]).optional(),
    subscriptionStatus: z.enum(["trialing", "active", "past_due", "canceled", "expired"]).optional(),
    trialEndsAt: z.number().int().nullable().optional(),
    currentPeriodEnd: z.number().int().nullable().optional()
  })
  .refine((value) => Object.keys(value).length > 0, { message: "No changes" });

export async function PATCH(req: NextRequest, context: { params: Promise<{ uid: string }> }) {
  const auth = await requireMembershipAdmin(req);
  if ("error" in auth) return auth.error;

  const { uid } = await context.params;
  if (!uid || uid.includes("/")) {
    return NextResponse.json({ ok: false, error: "invalid_uid" }, { status: 400 });
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "invalid_body", message: parsed.error.issues[0]?.message }, { status: 400 });
  }

  const ref = getAdminDb().collection("users").doc(uid);
  const existing = await ref.get();
  if (!existing.exists) {
    return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  const now = Date.now();
  await ref.set(
    {
      ...parsed.data,
      updatedAt: now
    },
    { merge: true }
  );

  const next = await ref.get();
  const profile = profileFromFirestore(uid, next.data() as Record<string, unknown>);
  return NextResponse.json({
    ok: true,
    user: {
      uid: profile.uid,
      email: profile.email,
      displayName: profile.displayName,
      role: profile.role,
      planTier: profile.planTier,
      subscriptionStatus: profile.subscriptionStatus,
      trialEndsAt: profile.trialEndsAt,
      currentPeriodEnd: profile.currentPeriodEnd,
      usage: profile.usage,
      legacyUnmetered: profile.legacyUnmetered
    }
  });
}
