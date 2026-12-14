import type { Firestore } from "firebase-admin/firestore";

export const MEMBERSHIP_NUMBER_START = 1000;
const COUNTER_COLLECTION = "dimConfig";
const COUNTER_DOC = "membershipNumbers";

function counterRef(db: Firestore) {
  return db.collection(COUNTER_COLLECTION).doc(COUNTER_DOC);
}

function asMembershipNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < MEMBERSHIP_NUMBER_START) {
    return null;
  }
  return value;
}

/** Read the highest assigned profile number across users (for counter bootstrap). */
export async function scanMaxMembershipNumber(db: Firestore): Promise<number> {
  const snap = await db.collection("users").select("membershipNumber").get();
  let max = MEMBERSHIP_NUMBER_START - 1;
  snap.forEach((doc) => {
    const n = asMembershipNumber(doc.data()?.membershipNumber);
    if (n != null && n > max) max = n;
  });
  return max;
}

/** Ensure counter is at least max(existing)+1 before allocating. */
export async function syncMembershipNumberCounter(db: Firestore): Promise<number> {
  const maxExisting = await scanMaxMembershipNumber(db);
  const floor = maxExisting + 1;
  const ref = counterRef(db);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = asMembershipNumber(snap.data()?.next) ?? MEMBERSHIP_NUMBER_START;
    const next = Math.max(current, floor);
    tx.set(ref, { next, updatedAt: Date.now() }, { merge: true });
  });
  return floor;
}

/**
 * Assign a unique membershipNumber to a user if missing.
 * Returns the existing or newly assigned number.
 */
export async function ensureUserMembershipNumber(
  db: Firestore,
  uid: string
): Promise<number | null> {
  const userRef = db.collection("users").doc(uid);
  const existingSnap = await userRef.get();
  if (!existingSnap.exists) return null;
  const already = asMembershipNumber(existingSnap.data()?.membershipNumber);
  if (already != null) return already;

  await syncMembershipNumberCounter(db);

  return db.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) return null;
    const existing = asMembershipNumber(userSnap.data()?.membershipNumber);
    if (existing != null) return existing;

    const cRef = counterRef(db);
    const counterSnap = await tx.get(cRef);
    const next = asMembershipNumber(counterSnap.data()?.next) ?? MEMBERSHIP_NUMBER_START;
    const now = Date.now();
    tx.set(cRef, { next: next + 1, updatedAt: now }, { merge: true });
    tx.set(userRef, { membershipNumber: next, updatedAt: now }, { merge: true });
    return next;
  });
}

/**
 * Backfill missing membership numbers for a set of user docs.
 * Returns a map of uid → membershipNumber.
 */
export async function ensureMembershipNumbersForProfiles(
  db: Firestore,
  docs: Array<{ id: string; data: Record<string, unknown> }>
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  const missing: string[] = [];

  for (const doc of docs) {
    const n = asMembershipNumber(doc.data.membershipNumber);
    if (n != null) result.set(doc.id, n);
    else missing.push(doc.id);
  }

  if (!missing.length) return result;

  await syncMembershipNumberCounter(db);

  for (const uid of missing) {
    const number = await ensureUserMembershipNumber(db, uid);
    if (number != null) result.set(uid, number);
  }

  return result;
}

export function parseMembershipNumber(value: unknown): number | null {
  return asMembershipNumber(value);
}
