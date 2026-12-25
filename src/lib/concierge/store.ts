import { randomInt } from "node:crypto";
import { getAdminDb } from "@/lib/firebase/admin";

export type QuoteLine = {
  id: string;
  kind: string;
  title: string;
  detail: string;
  priceUSD: number;
  bookBy: "dimad" | "member";
  link: string;
};

export type Consultation = {
  slotId: string;
  label: string;
  date: string;
  startTime: string;
  endTime: string;
  mode: "video" | "phone" | "";
  skipped: boolean;
  confirmed: boolean;
};

const CONCIERGES = ["Justin Jeziorski"];

const STATUSES = [
  "New",
  "Agent Assigned",
  "Itinerary in Progress",
  "Itinerary for Review",
  "Itinerary Approved",
  "Booking Confirmed",
  "Closed"
];

function clip(value: unknown, max: number) {
  return String(value ?? "").trim().slice(0, max);
}

function budgetBound(value: unknown) {
  const amount = Math.round(Number(value));
  if (!Number.isFinite(amount)) return 0;
  return Math.max(0, Math.min(50000, amount));
}

function legsOf(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 6).map((item) => {
    const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      origin: clip(row.origin, 180),
      originIata: clip(row.originIata, 8),
      originFlexible: row.originFlexible === true,
      destination: clip(row.destination, 180),
      destinationIata: clip(row.destinationIata, 8),
      destinationFlexible: row.destinationFlexible === true,
      date: clip(row.date, 20)
    };
  }).filter((leg) => leg.origin || leg.destination || leg.date);
}

function companionsOf(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 8).map((item) => {
    const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      fullName: clip(row.fullName, 120),
      birthDate: clip(row.birthDate, 20),
      nationality: clip(row.nationality, 80)
    };
  }).filter((row) => row.fullName || row.birthDate || row.nationality);
}

function trips() {
  return getAdminDb().collection("conciergeTrips");
}

function ticketNumbers() {
  return getAdminDb().collection("conciergeTicketNumbers");
}

/** Demo trips already on the desk. Reserved so a new trip can never draw them. */
const DEMO_TICKET_IDS = ["DIM-482916", "DIM-193704", "DIM-650281"];

let demoReserved = false;
let legacyMigrated = false;

export async function ensureDemoTicketNumbers() {
  if (demoReserved) return;
  const col = ticketNumbers();
  for (const id of DEMO_TICKET_IDS) {
    const ref = col.doc(id);
    const snap = await ref.get();
    if (!snap.exists) {
      await ref.set({ id, demo: true, createdAt: new Date().toISOString() });
    }
  }
  demoReserved = true;
}

export async function allocateTicketId() {
  await ensureDemoTicketNumbers();
  const db = getAdminDb();
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const id = `DIM-${String(randomInt(0, 1_000_000)).padStart(6, "0")}`;
    const numberRef = ticketNumbers().doc(id);
    const tripRef = trips().doc(id);
    try {
      const reserved = await db.runTransaction(async (tx) => {
        const numberSnap = await tx.get(numberRef);
        const tripSnap = await tx.get(tripRef);
        if (numberSnap.exists || tripSnap.exists) return false;
        tx.set(numberRef, { id, createdAt: new Date().toISOString() });
        return true;
      });
      if (reserved) return id;
    } catch (err) {
      const code = (err as { code?: number }).code;
      if (code !== 6 && code !== 10) throw err;
    }
  }
  const error = new Error("Could not reserve a ticket number.");
  (error as Error & { status: number }).status = 503;
  throw error;
}

async function moveCalendarEvent(uid: string, fromTripId: string, toTripId: string) {
  if (!uid) return;
  const col = getAdminDb().collection("users").doc(uid).collection("dimad_calendar_events");
  for (const prefix of ["cg-", "cg-admin-"]) {
    const from = await col.doc(`${prefix}${fromTripId}`).get();
    if (!from.exists) continue;
    const data = from.data() || {};
    await col.doc(`${prefix}${toTripId}`).set({ ...data, id: `${prefix}${toTripId}` }, { merge: true });
    await from.ref.delete();
  }
}

async function migrateLegacyTicketIds() {
  if (legacyMigrated) return;
  await ensureDemoTicketNumbers();
  const snap = await trips().get();
  for (const doc of snap.docs) {
    if (!/^TCK-\d+$/.test(doc.id)) continue;
    const data = doc.data() as Record<string, unknown>;
    const id = await allocateTicketId();
    await trips().doc(id).set({ ...data, id, legacyId: doc.id });
    const memberUid = String(data.memberUid || "");
    const agentUid = String(data.agentUid || "");
    await moveCalendarEvent(memberUid, doc.id, id);
    if (agentUid && agentUid !== memberUid) await moveCalendarEvent(agentUid, doc.id, id);
    await doc.ref.delete();
  }
  legacyMigrated = true;
}

function asTrip(id: string, data: Record<string, unknown>): { id: string } & Record<string, unknown> {
  return { id, ...data };
}

function consultationOf(raw: unknown): Consultation {
  const row = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const mode = row.mode === "phone" ? "phone" : row.mode === "video" ? "video" : "";
  return {
    slotId: clip(row.slotId, 40),
    label: clip(row.label, 120),
    date: clip(row.date, 20),
    startTime: clip(row.startTime, 8),
    endTime: clip(row.endTime, 8),
    mode,
    skipped: Boolean(row.skipped),
    confirmed: Boolean(row.confirmed)
  };
}

function linesOf(raw: unknown): QuoteLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((row, index) => {
      const item = (row && typeof row === "object" ? row : {}) as Record<string, unknown>;
      const title = clip(item.title, 120);
      if (!title) return null;
      const price = Number(item.priceUSD);
      return {
        id: clip(item.id, 40) || `line-${index + 1}`,
        kind: clip(item.kind, 24) || "other",
        title,
        detail: clip(item.detail, 400),
        priceUSD: Number.isFinite(price) && price > 0 ? Math.round(price) : 0,
        bookBy: item.bookBy === "member" ? "member" : "dimad",
        link: clip(item.link, 400)
      } satisfies QuoteLine;
    })
    .filter((line): line is QuoteLine => Boolean(line));
}

function tripCity(value: string) {
  const text = value.trim();
  if (!text) return "Destination";
  const head = text.split("(")[0]?.split("—")[0]?.split(" - ")[0]?.trim() || "";
  return head || text;
}

function formalName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Member";
  if (parts.length === 1) return parts[0];
  return `${parts[parts.length - 1]}, ${parts.slice(0, -1).join(" ")}`;
}

function tripTitle(fullName: string, destination: string) {
  return `${formalName(fullName)}: ${tripCity(destination)} Trip`;
}

function intakeOf(raw: unknown) {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const serviceMode = row.serviceMode === "booking" ? "booking" : row.serviceMode === "concierge" ? "concierge" : "";
  if (!serviceMode) return null;
  const gatesIn = (row.gates && typeof row.gates === "object" ? row.gates : {}) as Record<string, unknown>;
  const gates: Record<string, boolean> = {};
  for (const key of ["flights", "ground", "stay", "dining", "activities", "relocation"]) {
    if (gatesIn[key] === true) gates[key] = true;
  }
  const optIn = (row.optional && typeof row.optional === "object" ? row.optional : {}) as Record<string, unknown>;
  const optional: Record<string, string | boolean> = {};
  for (const [key, value] of Object.entries(optIn)) {
    if (typeof value === "boolean") optional[key] = value;
    else if (Array.isArray(value)) optional[key] = clip(value.map((item) => String(item)).join(", "), 400);
    else if (value != null && String(value).trim()) optional[key] = clip(value, 400);
  }
  return {
    serviceMode,
    fullName: clip(row.fullName, 120),
    email: clip(row.email, 160),
    dialCode: clip(row.dialCode, 8),
    phone: clip(row.phone, 80),
    birthDate: clip(row.birthDate, 20),
    companions: companionsOf(row.companions),
    contact: clip(row.contact, 200),
    nationality: clip(row.nationality, 80),
    passportSixMonths: row.passportSixMonths === true,
    travelers: clip(row.travelers, 20) || "1",
    ages: clip(row.ages, 80),
    routeType: row.routeType === "oneway" || row.routeType === "multi" || row.routeType === "round" ? row.routeType : "",
    legs: legsOf(row.legs),
    dateFlex: clip(row.dateFlex, 160),
    budget: clip(row.budget, 80),
    budgetAmount: budgetBound(row.budgetAmount),
    redeemCredits: row.redeemCredits === true,
    useDimPoints: row.useDimPoints === true,
    gates,
    optional,
    notes: clip(row.notes, 2000)
  };
}

function claimedConcierge(value: unknown) {
  const name = clip(value, 80);
  if (CONCIERGES.includes(name)) return name;
  const error = new Error("Choose a concierge.");
  (error as Error & { status: number }).status = 400;
  throw error;
}

function quoteTotal(lines: QuoteLine[]) {
  return lines.reduce((sum, line) => sum + line.priceUSD, 0);
}

function calendarEvent(tripId: string, trip: Record<string, unknown>, confirmed: boolean, admin = false) {
  const consult = consultationOf(trip.consultation);
  return {
    id: admin ? `cg-admin-${tripId}` : `cg-${tripId}`,
    title: `Concierge consult (${confirmed ? "confirmed" : "requested"})`,
    date: consult.date,
    startTime: consult.startTime,
    endTime: consult.endTime || consult.startTime,
    time: consult.startTime,
    type: "meeting",
    source: "dimad Concierge",
    tone: "amber",
    notes: `${clip(trip.origin, 80)} → ${clip(trip.destination, 80)}${consult.mode ? ` · ${consult.mode}` : ""}`,
    reminder: "none",
    cancelled: false
  };
}

async function writeCalendar(uid: string, event: ReturnType<typeof calendarEvent> | null) {
  if (!uid || !event?.date || !event.startTime) return null;
  await getAdminDb().collection("users").doc(uid).collection("dimad_calendar_events").doc(event.id).set(event, { merge: true });
  return event;
}

export async function listTrips(uid: string, staff: boolean) {
  await migrateLegacyTicketIds();
  const snap = staff ? await trips().get() : await trips().where("memberUid", "==", uid).get();
  return snap.docs
    .map((doc) => asTrip(doc.id, doc.data() as Record<string, unknown>))
    .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));
}

export async function createTrip(memberUid: string, body: Record<string, unknown>) {
  const origin = clip(body.origin, 180);
  const destination = clip(body.destination, 180);
  if (!origin || !destination) {
    const error = new Error("Choose an origin and destination.");
    (error as Error & { status: number }).status = 400;
    throw error;
  }
  const id = await allocateTicketId();
  const now = new Date().toISOString();
  const consultation = consultationOf(body.consultation);
  const tripType = clip(body.tripType, 40) || "Business";
  const memberName = clip(body.memberName, 120) || "Member";
  const trip = {
    id,
    memberUid,
    memberName,
    memberEmail: clip(body.memberEmail, 160),
    title: tripTitle(memberName, destination),
    origin,
    destination,
    originIata: clip(body.originIata, 8),
    destinationIata: clip(body.destinationIata, 8),
    dates: clip(body.dates, 400) || `${clip(body.startDate, 20) || "TBD"} - ${clip(body.endDate, 20) || "TBD"}`,
    startDate: clip(body.startDate, 20),
    endDate: clip(body.endDate, 20),
    type: tripType,
    travelers: clip(body.travelers, 40) || "1",
    budget: clip(body.budget, 80),
    cabin: clip(body.cabin, 40),
    mustHaves: clip(body.mustHaves, 800),
    alreadyBooked: clip(body.alreadyBooked, 800),
    status: "New",
    statusStep: 0,
    assignedAgent: "Unassigned",
    agentUid: "",
    costDIM: Math.max(0, Math.round(Number(body.costDIM) || 5000)),
    tier: clip(body.tier, 48) || "Standard (72h)",
    createdAt: now,
    updatedAt: now,
    quoteAmountUSD: 0,
    quoteApproved: false,
    quoteLines: [] as QuoteLine[],
    consultation,
    intake: intakeOf(body.intake),
    itineraryDetails: {
      flight: "Pending concierge search",
      stay: "Pending concierge search",
      transfers: "Pending concierge search"
    },
    messages: [
      {
        id: "m1",
        sender: "system",
        text: consultation.skipped
          ? "Trip request received and sent to the Admin Portal as an open ticket. No consultation call requested."
          : `Trip request received and sent to the Admin Portal as an open ticket. Consultation requested for ${consultation.label}. It is on your dimad Calendar and will be confirmed when a concierge claims the ticket.`,
        time: "Just now",
        at: now
      },
      {
        id: "m2",
        sender: "user",
        text: clip(body.requestDetails, 2000) || "Please plan this trip from the intake.",
        time: "Just now",
        at: now
      }
    ]
  };
  await trips().doc(id).set(trip);
  const memberEvent = consultation.skipped ? null : await writeCalendar(memberUid, calendarEvent(id, trip, false));
  return { trip, memberEvent };
}

export async function acceptTrip(adminUid: string, _adminEmail: string | null, tripId: string, conciergeName?: unknown) {
  const ref = trips().doc(tripId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const trip = snap.data() as Record<string, unknown>;
  const now = new Date().toISOString();
  const prior = consultationOf(trip.consultation);
  const consultation = { ...prior, confirmed: !prior.skipped };
  const name = claimedConcierge(conciergeName);
  const currentAgent = String(trip.assignedAgent || "");
  const unclaimed = String(trip.status || "New") === "New" || !currentAgent || /unassigned|assigning/i.test(currentAgent);
  const messages = [
    ...((trip.messages as unknown[]) || []),
    {
      id: `m-${Date.now()}`,
      sender: "system",
      text: consultation.skipped || prior.confirmed
        ? `${name} claimed this ticket.`
        : `${name} claimed this ticket and confirmed the consultation.`,
      time: "Just now",
      at: now
    }
  ];
  const next = {
    ...trip,
    id: tripId,
    status: unclaimed ? "Agent Assigned" : String(trip.status || "New"),
    statusStep: unclaimed ? Math.max(Number(trip.statusStep) || 0, 1) : Number(trip.statusStep) || 0,
    assignedAgent: name,
    agentUid: adminUid,
    consultation,
    messages,
    updatedAt: now
  };
  await ref.set(next, { merge: true });
  const sameCalendar = adminUid === trip.memberUid;
  const memberEvent = consultation.skipped ? null : await writeCalendar(String(trip.memberUid || ""), calendarEvent(tripId, next, true));
  const adminEvent =
    consultation.skipped || sameCalendar
      ? null
      : await writeCalendar(adminUid, calendarEvent(tripId, next, true, true));
  return { trip: next, memberEvent, adminEvent, sameCalendar };
}

export async function updateTrip(tripId: string, body: Record<string, unknown>) {
  const ref = trips().doc(tripId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const trip = snap.data() as Record<string, unknown>;
  const now = new Date().toISOString();
  const status = STATUSES.includes(String(body.status)) ? String(body.status) : String(trip.status || "New");
  const quoteLines = body.quoteLines ? linesOf(body.quoteLines) : linesOf(trip.quoteLines);
  const messages = [...((trip.messages as unknown[]) || [])];
  if (status !== trip.status) {
    messages.push({
      id: `m-${Date.now()}`,
      sender: "system",
      text: `Status updated: ${status}.`,
      time: "Just now",
      at: now
    });
  }
  if (body.quoteLines && status === "Itinerary for Review") {
    messages.push({
      id: `m-${Date.now()}-q`,
      sender: "agent",
      text: "Draft itinerary and pricing are ready for review.",
      time: "Just now",
      at: now,
      isItineraryCard: true
    });
  }
  const next = {
    ...trip,
    status,
    statusStep: Math.max(0, STATUSES.indexOf(status)),
    quoteLines,
    quoteAmountUSD: quoteTotal(quoteLines),
    messages,
    updatedAt: now
  };
  await ref.set(next, { merge: true });
  return next;
}

export async function addMessage(tripId: string, sender: "user" | "agent", text: string, memberUid: string, staff: boolean) {
  const ref = trips().doc(tripId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const trip = snap.data() as Record<string, unknown>;
  if (!staff && trip.memberUid !== memberUid) return null;
  if (!staff && trip.status === "Closed") {
    const error = new Error("This trip is closed.");
    (error as Error & { status: number }).status = 403;
    throw error;
  }
  const now = new Date().toISOString();
  const message = { id: `m-${Date.now()}`, sender, text: clip(text, 2000), time: "Just now", at: now };
  if (!message.text) return trip;
  const messages = [...((trip.messages as unknown[]) || []), message];
  await ref.set({ messages, updatedAt: now }, { merge: true });
  return { ...trip, messages, updatedAt: now };
}

export async function approveTrip(memberUid: string, tripId: string) {
  const ref = trips().doc(tripId);
  const snap = await ref.get();
  if (!snap.exists) return null;
  const trip = snap.data() as Record<string, unknown>;
  if (trip.memberUid !== memberUid) return null;
  const now = new Date().toISOString();
  const messages = [
    ...((trip.messages as unknown[]) || []),
    {
      id: `m-${Date.now()}`,
      sender: "user",
      text: `Approved the quote of $${Number(trip.quoteAmountUSD || 0).toLocaleString()}.`,
      time: "Just now",
      at: now
    },
    {
      id: `m-${Date.now()}-s`,
      sender: "system",
      text: "Status updated: Booking Confirmed.",
      time: "Just now",
      at: now
    }
  ];
  const next = { ...trip, status: "Booking Confirmed", statusStep: 5, quoteApproved: true, messages, updatedAt: now };
  await ref.set(next, { merge: true });
  return next;
}
