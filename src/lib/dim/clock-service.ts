import { DateTime } from "luxon";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  earningTierKey,
  hourlyRate,
  loadDimConfig,
  type LoadedDimConfig
} from "@/lib/dim/config";
import { DimError } from "@/lib/dim/errors";
import { evaluateMilestones } from "@/lib/dim/milestones";
import {
  clockDayRef,
  clockMonthRef,
  clockSessionRef,
  dimClockStateRef,
  dimMembershipRef
} from "@/lib/dim/paths";
import type { ClockStateDoc, MembershipDoc } from "@/lib/dim/types";
import { creditDim } from "@/lib/dim/wallet-service";

export type CloseReason = "USER" | "INACTIVITY" | "DAILY_CAP" | "MONTHLY_CAP" | "ADMIN";
export type PayoutStatus = "none" | "pending" | "paid";

export type ClockSessionDoc = {
  status: "active" | "closed";
  clockedInAt: FirebaseFirestore.Timestamp;
  lastFocusedAt: FirebaseFirestore.Timestamp;
  clockedOutAt: FirebaseFirestore.Timestamp | null;
  closeReason: CloseReason | null;
  timeZone: string;
  tierKeySnapshot: string;
  ratePerHourSnapshot: number;
  segments: Array<{ date: string; seconds: number }>;
  creditedSeconds: number;
  billableHours: number;
  payoutDim: number;
  payoutStatus: PayoutStatus;
  payoutLedgerId: string | null;
};

export type CloseSessionResult = {
  sessionId: string;
  creditedSeconds: number;
  payoutDim: number;
  payoutStatus: PayoutStatus;
  closeReason: CloseReason;
  message?: string;
  idempotentReplay?: boolean;
};

export type ClockStatusResult = {
  activeSession: {
    sessionId: string;
    clockedInAt: string;
    lastFocusedAt: string;
    timeZone: string;
    ratePerHourSnapshot: number;
  } | null;
  today: { date: string; usedSeconds: number; remainingSeconds: number; remainingHours: number };
  month: { ym: string; usedSeconds: number; remainingSeconds: number; remainingHours: number };
  paused?: { message: string };
  capReached?: { message: string };
};

function tsToMs(
  ts: FirebaseFirestore.Timestamp | Date | { toMillis?: () => number } | null | undefined
): number {
  if (!ts) return 0;
  if (typeof (ts as FirebaseFirestore.Timestamp).toMillis === "function") {
    return (ts as FirebaseFirestore.Timestamp).toMillis();
  }
  if (ts instanceof Date) return ts.getTime();
  return 0;
}

export function validateTimeZone(timeZone: string): void {
  const tz = String(timeZone || "").trim();
  if (!tz) {
    throw new DimError("INVALID_TIMEZONE", "Time zone is required");
  }
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz }).format(new Date());
  } catch {
    throw new DimError("INVALID_TIMEZONE", "Invalid IANA time zone");
  }
}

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

function emptyClockState(): ClockStateDoc {
  return { activeSessionId: null, activeDaysCount: 0, recentActionMs: [] };
}

function checkClockRateLimit(
  recentActionMs: number[],
  config: LoadedDimConfig,
  nowMs: number
): void {
  const { maxActions, windowSeconds } = config.economy.clockRateLimit;
  const windowStart = nowMs - windowSeconds * 1000;
  const inWindow = recentActionMs.filter((t) => t >= windowStart);
  if (inWindow.length >= maxActions) {
    throw new DimError(
      "CLOCK_RATE_LIMIT_EXCEEDED",
      "Maximum clock-in attempts exceeded. Please wait 60 seconds, refresh the page, and try again.",
      429
    );
  }
}

function bumpRecentActions(recentActionMs: number[], nowMs: number, keep: number): number[] {
  const trimmed = [...recentActionMs, nowMs];
  return trimmed.slice(-keep);
}

function localDateKey(ms: number, timeZone: string): string {
  return DateTime.fromMillis(ms, { zone: timeZone }).toFormat("yyyy-MM-dd");
}

function localMonthKey(ms: number, timeZone: string): string {
  return DateTime.fromMillis(ms, { zone: timeZone }).toFormat("yyyy-MM");
}

function daysInMonthForKey(ym: string, timeZone: string): number {
  const [y, m] = ym.split("-").map(Number);
  return DateTime.fromObject({ year: y, month: m, day: 1 }, { zone: timeZone }).daysInMonth!;
}

function splitSessionSegments(
  startMs: number,
  endMs: number,
  timeZone: string
): Array<{ date: string; seconds: number }> {
  if (endMs <= startMs) return [];
  const segments: Array<{ date: string; seconds: number }> = [];
  let cursor = startMs;
  while (cursor < endMs) {
    const dt = DateTime.fromMillis(cursor, { zone: timeZone });
    const date = dt.toFormat("yyyy-MM-dd");
    const nextDayStart = dt.startOf("day").plus({ days: 1 }).toMillis();
    const segmentEnd = Math.min(endMs, nextDayStart);
    const seconds = Math.floor((segmentEnd - cursor) / 1000);
    if (seconds > 0) segments.push({ date, seconds });
    cursor = segmentEnd;
  }
  return segments;
}

function inactivityCutoffMs(lastFocusedMs: number, inactivitySeconds: number): number {
  return lastFocusedMs + inactivitySeconds * 1000;
}

function sessionEffectiveEndMs(
  nowMs: number,
  lastFocusedMs: number,
  inactivitySeconds: number
): number {
  return Math.min(nowMs, inactivityCutoffMs(lastFocusedMs, inactivitySeconds));
}

type DayMonthUsage = {
  creditedSeconds: number;
  adminAdjustmentSeconds: number;
  activeDay: boolean;
};

function dayUsed(doc: DayMonthUsage | undefined, maxPerDay: number): number {
  const credited = Math.max(0, Number(doc?.creditedSeconds) || 0);
  const admin = Number(doc?.adminAdjustmentSeconds) || 0;
  return Math.max(0, credited + admin);
}

function monthCapSeconds(ym: string, timeZone: string, maxPerDay: number): number {
  return daysInMonthForKey(ym, timeZone) * maxPerDay;
}

type SegmentCreditPlan = {
  segments: Array<{ date: string; seconds: number }>;
  creditedSeconds: number;
  stopReason: CloseReason | null;
};

async function planSegmentCredits(
  userId: string,
  rawSegments: Array<{ date: string; seconds: number }>,
  timeZone: string,
  config: LoadedDimConfig,
  tx: FirebaseFirestore.Transaction
): Promise<SegmentCreditPlan> {
  const db = getAdminDb();
  const maxPerDay = config.economy.maxClockSecondsPerDay;
  const credited: Array<{ date: string; seconds: number }> = [];
  let total = 0;
  let stopReason: CloseReason | null = null;

  const dayCache = new Map<string, DayMonthUsage>();
  const monthCache = new Map<string, number>();

  for (const seg of rawSegments) {
    if (stopReason) break;
    const dayRef = clockDayRef(db, userId, seg.date);
    if (!dayCache.has(seg.date)) {
      const snap = await tx.get(dayRef);
      dayCache.set(seg.date, (snap.data() as DayMonthUsage) || {
        creditedSeconds: 0,
        adminAdjustmentSeconds: 0,
        activeDay: false
      });
    }
    const ym = seg.date.slice(0, 7);
    if (!monthCache.has(ym)) {
      const monthRef = clockMonthRef(db, userId, ym);
      const snap = await tx.get(monthRef);
      monthCache.set(ym, Number(snap.data()?.creditedSeconds) || 0);
    }

    const used = dayUsed(dayCache.get(seg.date), maxPerDay);
    const dayRemaining = Math.max(0, maxPerDay - used);
    const monthUsed = monthCache.get(ym) || 0;
    const monthRemaining = Math.max(0, monthCapSeconds(ym, timeZone, maxPerDay) - monthUsed);

    if (dayRemaining <= 0) {
      stopReason = "DAILY_CAP";
      break;
    }
    if (monthRemaining <= 0) {
      stopReason = "MONTHLY_CAP";
      break;
    }

    const credit = Math.min(seg.seconds, dayRemaining, monthRemaining);
    if (credit <= 0) {
      stopReason = monthRemaining <= 0 ? "MONTHLY_CAP" : "DAILY_CAP";
      break;
    }

    credited.push({ date: seg.date, seconds: credit });
    total += credit;

    const dayDoc = dayCache.get(seg.date)!;
    dayDoc.creditedSeconds = (Number(dayDoc.creditedSeconds) || 0) + credit;
    monthCache.set(ym, monthUsed + credit);

    if (credit < seg.seconds) {
      stopReason = monthRemaining <= credit ? "MONTHLY_CAP" : "DAILY_CAP";
      break;
    }
  }

  return { segments: credited, creditedSeconds: total, stopReason };
}

async function fulfillSessionPayout(userId: string, sessionId: string): Promise<void> {
  const db = getAdminDb();
  const ref = clockSessionRef(db, userId, sessionId);
  const snap = await ref.get();
  if (!snap.exists) return;
  const data = snap.data() as ClockSessionDoc;
  if (data.payoutStatus === "paid") return;
  if (data.payoutStatus !== "pending") return;

  const payoutDim = Number(data.payoutDim) || 0;
  const idempotencyKey = `clockin:${userId}:${sessionId}`;

  if (payoutDim <= 0) {
    await ref.set({ payoutStatus: "paid", payoutLedgerId: null }, { merge: true });
    await evaluateMilestones(userId);
    return;
  }

  await creditDim({
    userId,
    amount: payoutDim,
    type: "CLOCK_IN",
    idempotencyKey,
    reason: "Clock-in session earnings",
    referenceType: "clock_session",
    referenceId: sessionId,
    metadata: {
      creditedSeconds: data.creditedSeconds,
      ratePerHourSnapshot: data.ratePerHourSnapshot
    }
  });

  await ref.set({ payoutStatus: "paid", payoutLedgerId: idempotencyKey }, { merge: true });
  await evaluateMilestones(userId);
}

export async function closeSession(args: {
  userId: string;
  sessionId: string;
  requestedEndAt: number;
  reason: CloseReason;
}): Promise<CloseSessionResult> {
  const db = getAdminDb();
  const config = await loadDimConfig();
  const nowMs = Date.now();
  const requested = Math.min(args.requestedEndAt, nowMs);

  const closeResult = await db.runTransaction(async (tx) => {
    const sessionRef = clockSessionRef(db, args.userId, args.sessionId);
    const stateRef = dimClockStateRef(db, args.userId);
    const [sessionSnap, stateSnap] = await Promise.all([tx.get(sessionRef), tx.get(stateRef)]);

    if (!sessionSnap.exists) {
      throw new DimError("NOT_CLOCKED_IN", "No clock session found");
    }

    const session = sessionSnap.data() as ClockSessionDoc;
    if (session.status === "closed") {
      return {
        idempotent: true as const,
        sessionId: args.sessionId,
        creditedSeconds: Number(session.creditedSeconds) || 0,
        payoutDim: Number(session.payoutDim) || 0,
        payoutStatus: session.payoutStatus,
        closeReason: session.closeReason || args.reason
      };
    }

    const lastFocusedMs = tsToMs(session.lastFocusedAt);
    const clockedInMs = tsToMs(session.clockedInAt);
    const inactivityEnd = inactivityCutoffMs(lastFocusedMs, config.economy.inactivityWindowSeconds);
    const endMs = Math.min(requested, nowMs, inactivityEnd);
    if (endMs <= clockedInMs) {
      const closeReason = args.reason;
      tx.set(
        sessionRef,
        {
          status: "closed",
          clockedOutAt: Timestamp.fromMillis(endMs),
          closeReason,
          segments: [],
          creditedSeconds: 0,
          billableHours: 0,
          payoutDim: 0,
          payoutStatus: "none" as PayoutStatus,
          payoutLedgerId: null
        },
        { merge: true }
      );
      const state = stateSnap.exists ? (stateSnap.data() as ClockStateDoc) : emptyClockState();
      if (state.activeSessionId === args.sessionId) {
        tx.set(stateRef, { activeSessionId: null }, { merge: true });
      }
      return {
        idempotent: false as const,
        sessionId: args.sessionId,
        creditedSeconds: 0,
        payoutDim: 0,
        payoutStatus: "none" as PayoutStatus,
        closeReason
      };
    }

    const rawSegments = splitSessionSegments(clockedInMs, endMs, session.timeZone);
    const plan = await planSegmentCredits(args.userId, rawSegments, session.timeZone, config, tx);

    const closeReason = plan.stopReason || args.reason;
    const creditedSeconds = plan.creditedSeconds;
    const rate = Number(session.ratePerHourSnapshot) || 0;
    const payoutDim = Math.floor((creditedSeconds * rate) / 3600);
    const billableHours = Math.floor(creditedSeconds / 3600);
    const payoutStatus: PayoutStatus = payoutDim > 0 ? "pending" : creditedSeconds > 0 ? "paid" : "none";

    const byDate = new Map<string, number>();
    for (const seg of plan.segments) {
      byDate.set(seg.date, (byDate.get(seg.date) || 0) + seg.seconds);
    }
    let activeDaysBump = 0;
    for (const [date, segTotal] of byDate) {
      const dayRef = clockDayRef(db, args.userId, date);
      const daySnap = await tx.get(dayRef);
      const prev = (daySnap.data() as DayMonthUsage) || {
        creditedSeconds: 0,
        adminAdjustmentSeconds: 0,
        activeDay: false
      };
      const nextCredited = (Number(prev.creditedSeconds) || 0) + segTotal;
      const wasActive = Boolean(prev.activeDay);
      const becameActive =
        !wasActive && nextCredited >= config.economy.activeDayMinSeconds;
      tx.set(
        dayRef,
        {
          creditedSeconds: nextCredited,
          adminAdjustmentSeconds: Number(prev.adminAdjustmentSeconds) || 0,
          activeDay: wasActive || becameActive
        },
        { merge: true }
      );
      if (becameActive) activeDaysBump += 1;
    }
    if (activeDaysBump > 0) {
      const state = stateSnap.exists ? (stateSnap.data() as ClockStateDoc) : emptyClockState();
      tx.set(
        stateRef,
        {
          activeDaysCount: (Number(state.activeDaysCount) || 0) + activeDaysBump
        },
        { merge: true }
      );
    }

    const monthTotals = new Map<string, number>();
    for (const seg of plan.segments) {
      const ym = seg.date.slice(0, 7);
      monthTotals.set(ym, (monthTotals.get(ym) || 0) + seg.seconds);
    }
    for (const [ym, add] of monthTotals) {
      const monthRef = clockMonthRef(db, args.userId, ym);
      const monthSnap = await tx.get(monthRef);
      const prevUsed = Number(monthSnap.data()?.creditedSeconds) || 0;
      tx.set(monthRef, { creditedSeconds: prevUsed + add }, { merge: true });
    }

    tx.set(
      sessionRef,
      {
        status: "closed",
        clockedOutAt: Timestamp.fromMillis(endMs),
        closeReason,
        segments: plan.segments,
        creditedSeconds,
        billableHours,
        payoutDim,
        payoutStatus,
        payoutLedgerId: null
      },
      { merge: true }
    );

    const state = stateSnap.exists ? (stateSnap.data() as ClockStateDoc) : emptyClockState();
    if (state.activeSessionId === args.sessionId) {
      tx.set(stateRef, { activeSessionId: null }, { merge: true });
    }

    return {
      idempotent: false as const,
      sessionId: args.sessionId,
      creditedSeconds,
      payoutDim,
      payoutStatus,
      closeReason
    };
  });

  let message: string | undefined;
  if (closeResult.closeReason === "DAILY_CAP") {
    message = "Daily 16-hour cap reached.";
  } else if (closeResult.closeReason === "MONTHLY_CAP") {
    message = "Monthly cap reached.";
  } else if (closeResult.closeReason === "INACTIVITY") {
    message = "Clock paused due to inactivity, clock back in.";
  }

  let payoutStatus = closeResult.payoutStatus;
  if (payoutStatus === "pending") {
    await fulfillSessionPayout(args.userId, args.sessionId);
    payoutStatus = "paid";
  }

  return {
    sessionId: closeResult.sessionId,
    creditedSeconds: closeResult.creditedSeconds,
    payoutDim: closeResult.payoutDim,
    payoutStatus,
    closeReason: closeResult.closeReason,
    message,
    idempotentReplay: closeResult.idempotent
  };
}

async function resolveStaleActiveSession(
  userId: string,
  config: LoadedDimConfig,
  nowMs: number
): Promise<CloseSessionResult | null> {
  const db = getAdminDb();
  const stateSnap = await dimClockStateRef(db, userId).get();
  const state = stateSnap.exists ? (stateSnap.data() as ClockStateDoc) : emptyClockState();
  const sessionId = state.activeSessionId;
  if (!sessionId) return null;

  const sessionSnap = await clockSessionRef(db, userId, sessionId).get();
  if (!sessionSnap.exists || (sessionSnap.data() as ClockSessionDoc).status !== "active") {
    await dimClockStateRef(db, userId).set({ activeSessionId: null }, { merge: true });
    return null;
  }

  const session = sessionSnap.data() as ClockSessionDoc;
  const lastFocusedMs = tsToMs(session.lastFocusedAt);
  const inactivityCutoff = inactivityCutoffMs(lastFocusedMs, config.economy.inactivityWindowSeconds);

  if (nowMs > inactivityCutoff) {
    return closeSession({
      userId,
      sessionId,
      requestedEndAt: inactivityCutoff,
      reason: "INACTIVITY"
    });
  }

  const endMs = sessionEffectiveEndMs(nowMs, lastFocusedMs, config.economy.inactivityWindowSeconds);
  const rawSegments = splitSessionSegments(tsToMs(session.clockedInAt), endMs, session.timeZone);
  const plan = await db.runTransaction(async (tx) =>
    planSegmentCredits(userId, rawSegments, session.timeZone, config, tx)
  );

  if (plan.stopReason === "DAILY_CAP" || plan.stopReason === "MONTHLY_CAP") {
    const capEndMs = findCapCloseEndMs(
      tsToMs(session.clockedInAt),
      endMs,
      session.timeZone,
      plan,
      rawSegments
    );
    return closeSession({
      userId,
      sessionId,
      requestedEndAt: capEndMs,
      reason: plan.stopReason
    });
  }

  return null;
}

function findCapCloseEndMs(
  clockedInMs: number,
  maxEndMs: number,
  timeZone: string,
  plan: SegmentCreditPlan,
  rawSegments: Array<{ date: string; seconds: number }>
): number {
  const creditedTotal = plan.segments.reduce((s, x) => s + x.seconds, 0);
  if (creditedTotal <= 0) return clockedInMs;
  let credited = 0;
  let cursor = clockedInMs;
  for (const seg of rawSegments) {
    const dt = DateTime.fromMillis(cursor, { zone: timeZone });
    const nextDayStart = dt.startOf("day").plus({ days: 1 }).toMillis();
    const segmentEnd = Math.min(maxEndMs, nextDayStart);
    const segSeconds = Math.floor((segmentEnd - cursor) / 1000);
    const applied = plan.segments.find((s) => s.date === seg.date && s.seconds > 0);
    const appliedSec = applied?.seconds ?? 0;
    credited += appliedSec;
    if (credited >= creditedTotal) {
      return cursor + appliedSec * 1000;
    }
    if (appliedSec < segSeconds) {
      return cursor + appliedSec * 1000;
    }
    cursor = segmentEnd;
    if (cursor >= maxEndMs) break;
  }
  return maxEndMs;
}

async function readCapUsage(
  userId: string,
  date: string,
  ym: string,
  timeZone: string,
  config: LoadedDimConfig
): Promise<{ dayUsed: number; monthUsed: number; monthCap: number }> {
  const db = getAdminDb();
  const [daySnap, monthSnap] = await Promise.all([
    clockDayRef(db, userId, date).get(),
    clockMonthRef(db, userId, ym).get()
  ]);
  const dayDoc = daySnap.data() as DayMonthUsage | undefined;
  const used = dayUsed(dayDoc, config.economy.maxClockSecondsPerDay);
  const monthUsed = Number(monthSnap.data()?.creditedSeconds) || 0;
  const monthCap = monthCapSeconds(ym, timeZone, config.economy.maxClockSecondsPerDay);
  return { dayUsed: used, monthUsed, monthCap };
}

export async function clockIn(args: { userId: string; timeZone: string }): Promise<{
  sessionId: string;
  clockedInAt: string;
  ratePerHour: number;
}> {
  validateTimeZone(args.timeZone);
  const config = await loadDimConfig();
  const nowMs = Date.now();
  const db = getAdminDb();

  await resolveStaleActiveSession(args.userId, config, nowMs);

  const date = localDateKey(nowMs, args.timeZone);
  const ym = localMonthKey(nowMs, args.timeZone);
  const caps = await readCapUsage(args.userId, date, ym, args.timeZone, config);
  if (caps.dayUsed >= config.economy.maxClockSecondsPerDay) {
    throw new DimError("DAILY_CAP_REACHED", "Daily 16-hour cap reached.");
  }
  if (caps.monthUsed >= caps.monthCap) {
    throw new DimError("MONTHLY_CAP_REACHED", "Monthly cap reached.");
  }

  let snapRate = 0;
  const sessionId = await db.runTransaction(async (tx) => {
    const stateRef = dimClockStateRef(db, args.userId);
    const membershipRef = dimMembershipRef(db, args.userId);
    const [stateSnap, membershipSnap] = await Promise.all([tx.get(stateRef), tx.get(membershipRef)]);

    const state = stateSnap.exists ? (stateSnap.data() as ClockStateDoc) : emptyClockState();
    if (state.activeSessionId) {
      throw new DimError("ALREADY_CLOCKED_IN", "You are already clocked in");
    }

    const recent = Array.isArray(state.recentActionMs) ? state.recentActionMs.map(Number) : [];
    checkClockRateLimit(recent, config, nowMs);
    const nextRecent = bumpRecentActions(recent, nowMs, config.economy.clockRateLimit.maxActions);

    const membership = defaultMembership(membershipSnap.data());
    const earnKey = earningTierKey(config, String(membership.tierKey || "free"), membership.status);
    const rate = hourlyRate(config, earnKey);
    snapRate = rate;
    const newId = db.collection("users").doc(args.userId).collection("clockSessions").doc().id;
    const sessionRef = clockSessionRef(db, args.userId, newId);
    const ts = Timestamp.fromMillis(nowMs);

    tx.set(sessionRef, {
      status: "active",
      clockedInAt: ts,
      lastFocusedAt: ts,
      clockedOutAt: null,
      closeReason: null,
      timeZone: args.timeZone,
      tierKeySnapshot: earnKey,
      ratePerHourSnapshot: rate,
      segments: [],
      creditedSeconds: 0,
      billableHours: 0,
      payoutDim: 0,
      payoutStatus: "none",
      payoutLedgerId: null
    } satisfies ClockSessionDoc);

    tx.set(
      stateRef,
      {
        activeSessionId: newId,
        recentActionMs: nextRecent,
        activeDaysCount: Number(state.activeDaysCount) || 0
      },
      { merge: true }
    );

    return newId;
  });

  return {
    sessionId,
    clockedInAt: new Date(nowMs).toISOString(),
    ratePerHour: snapRate
  };
}

export async function clockOut(args: { userId: string }): Promise<CloseSessionResult> {
  const config = await loadDimConfig();
  const nowMs = Date.now();
  const db = getAdminDb();

  const stateSnap = await dimClockStateRef(db, args.userId).get();
  const state = stateSnap.exists ? (stateSnap.data() as ClockStateDoc) : emptyClockState();
  const sessionId = state.activeSessionId;
  if (!sessionId) {
    throw new DimError("NOT_CLOCKED_IN", "You are not clocked in");
  }

  await db.runTransaction(async (tx) => {
    const stateRef = dimClockStateRef(db, args.userId);
    const stateDoc = await tx.get(stateRef);
    const st = stateDoc.exists ? (stateDoc.data() as ClockStateDoc) : emptyClockState();
    const recent = Array.isArray(st.recentActionMs) ? st.recentActionMs.map(Number) : [];
    checkClockRateLimit(recent, config, nowMs);
    const nextRecent = bumpRecentActions(recent, nowMs, config.economy.clockRateLimit.maxActions);
    tx.set(stateRef, { recentActionMs: nextRecent }, { merge: true });
  });

  return closeSession({
    userId: args.userId,
    sessionId,
    requestedEndAt: nowMs,
    reason: "USER"
  });
}

export async function focusPing(args: { userId: string }): Promise<
  | { ok: true; updated: boolean }
  | { ok: true; status: "paused"; message: string; close: CloseSessionResult }
> {
  const config = await loadDimConfig();
  const nowMs = Date.now();
  const db = getAdminDb();
  const stateSnap = await dimClockStateRef(db, args.userId).get();
  const state = stateSnap.exists ? (stateSnap.data() as ClockStateDoc) : emptyClockState();
  const sessionId = state.activeSessionId;
  if (!sessionId) {
    throw new DimError("NOT_CLOCKED_IN", "You are not clocked in");
  }

  const sessionRef = clockSessionRef(db, args.userId, sessionId);
  const sessionSnap = await sessionRef.get();
  if (!sessionSnap.exists || (sessionSnap.data() as ClockSessionDoc).status !== "active") {
    throw new DimError("NOT_CLOCKED_IN", "You are not clocked in");
  }

  const session = sessionSnap.data() as ClockSessionDoc;
  const lastFocusedMs = tsToMs(session.lastFocusedAt);
  const inactivityCutoff = inactivityCutoffMs(lastFocusedMs, config.economy.inactivityWindowSeconds);

  if (nowMs > inactivityCutoff) {
    const close = await closeSession({
      userId: args.userId,
      sessionId,
      requestedEndAt: inactivityCutoff,
      reason: "INACTIVITY"
    });
    return {
      ok: true,
      status: "paused",
      message: "Clock paused due to inactivity, clock back in.",
      close
    };
  }

  const minInterval = config.economy.focusPingMinIntervalSeconds * 1000;
  if (nowMs - lastFocusedMs < minInterval) {
    return { ok: true, updated: false };
  }

  await sessionRef.set({ lastFocusedAt: Timestamp.fromMillis(nowMs) }, { merge: true });
  return { ok: true, updated: true };
}

export async function getClockStatus(args: {
  userId: string;
  timeZone?: string;
}): Promise<ClockStatusResult> {
  const config = await loadDimConfig();
  const nowMs = Date.now();
  const db = getAdminDb();

  let tz = args.timeZone?.trim() || "";
  if (!tz) {
    const stateSnap = await dimClockStateRef(db, args.userId).get();
    const sessionId = (stateSnap.data() as ClockStateDoc | undefined)?.activeSessionId;
    if (sessionId) {
      const sess = await clockSessionRef(db, args.userId, sessionId).get();
      tz = String((sess.data() as ClockSessionDoc | undefined)?.timeZone || "UTC");
    } else {
      tz = "UTC";
    }
  }

  if (args.timeZone) validateTimeZone(tz);

  const staleClose = await resolveStaleActiveSession(args.userId, config, nowMs);

  const date = localDateKey(nowMs, tz);
  const ym = localMonthKey(nowMs, tz);
  const caps = await readCapUsage(args.userId, date, ym, tz, config);
  const maxPerDay = config.economy.maxClockSecondsPerDay;

  const stateSnap = await dimClockStateRef(db, args.userId).get();
  const sessionId = (stateSnap.data() as ClockStateDoc | undefined)?.activeSessionId ?? null;

  let activeSession: ClockStatusResult["activeSession"] = null;
  if (sessionId) {
    const sessSnap = await clockSessionRef(db, args.userId, sessionId).get();
    if (sessSnap.exists && (sessSnap.data() as ClockSessionDoc).status === "active") {
      const s = sessSnap.data() as ClockSessionDoc;
      activeSession = {
        sessionId,
        clockedInAt: new Date(tsToMs(s.clockedInAt)).toISOString(),
        lastFocusedAt: new Date(tsToMs(s.lastFocusedAt)).toISOString(),
        timeZone: s.timeZone,
        ratePerHourSnapshot: Number(s.ratePerHourSnapshot) || 0
      };
    }
  }

  const result: ClockStatusResult = {
    activeSession,
    today: {
      date,
      usedSeconds: caps.dayUsed,
      remainingSeconds: Math.max(0, maxPerDay - caps.dayUsed),
      remainingHours: Math.floor(Math.max(0, maxPerDay - caps.dayUsed) / 3600)
    },
    month: {
      ym,
      usedSeconds: caps.monthUsed,
      remainingSeconds: Math.max(0, caps.monthCap - caps.monthUsed),
      remainingHours: Math.floor(Math.max(0, caps.monthCap - caps.monthUsed) / 3600)
    }
  };

  if (staleClose?.closeReason === "INACTIVITY") {
    result.paused = { message: staleClose.message || "Clock paused due to inactivity, clock back in." };
  } else if (staleClose?.closeReason === "DAILY_CAP") {
    result.capReached = { message: staleClose.message || "Daily 16-hour cap reached." };
  } else if (staleClose?.closeReason === "MONTHLY_CAP") {
    result.capReached = { message: staleClose.message || "Monthly cap reached." };
  }

  return result;
}

export async function retryPendingPayouts(): Promise<{ processed: number; errors: number }> {
  const db = getAdminDb();
  const snap = await db.collectionGroup("clockSessions").where("payoutStatus", "==", "pending").get();
  let processed = 0;
  let errors = 0;
  for (const doc of snap.docs) {
    const uid = doc.ref.parent.parent?.id;
    if (!uid) continue;
    try {
      await fulfillSessionPayout(uid, doc.id);
      processed += 1;
    } catch (err) {
      console.error("[dim] retry payout failed", uid, doc.id, err);
      errors += 1;
    }
  }
  return { processed, errors };
}

export async function sweepStaleSessions(): Promise<{ closed: number; errors: number }> {
  const config = await loadDimConfig();
  const nowMs = Date.now();
  const db = getAdminDb();
  const snap = await db.collectionGroup("clockSessions").where("status", "==", "active").get();
  let closed = 0;
  let errors = 0;

  for (const doc of snap.docs) {
    const uid = doc.ref.parent.parent?.id;
    if (!uid) continue;
    try {
      const stateBefore = await dimClockStateRef(db, uid).get();
      const wasActive = (stateBefore.data() as ClockStateDoc | undefined)?.activeSessionId === doc.id;
      const result = await resolveStaleActiveSession(uid, config, nowMs);
      if (result && wasActive) closed += 1;
    } catch (err) {
      console.error("[dim] sweep session failed", uid, doc.id, err);
      errors += 1;
    }
  }

  return { closed, errors };
}