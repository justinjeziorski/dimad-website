"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  orderBy,
  query,
  setDoc,
  type Firestore
} from "firebase/firestore";
import {
  countCompletedToday,
  countSopItems,
  localDateKey,
  resetCompletedIfStale,
  type SopCompletionLog,
  type SopTemplate
} from "@/lib/sops/types";

const firebaseConfig = {
  apiKey: "AIzaSyBullSLn4jN1Q26-AatuBmuP_yIv9ugEkc",
  authDomain: "dimad-b463c.firebaseapp.com",
  projectId: "dimad-b463c",
  storageBucket: "dimad-b463c.firebasestorage.app",
  messagingSenderId: "123269277660",
  appId: "1:123269277660:web:2cfa4e826adf1c1e555119",
  measurementId: "G-G04BWQMK7E"
};

const LS_KEY = "dimad_sops_v1";

function firebaseApp(): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

function database(): Firestore {
  return getFirestore(firebaseApp());
}

export function getSopsAuth(): Auth {
  return getAuth(firebaseApp());
}

function sopRef(uid: string, sopId: string) {
  return doc(database(), "users", uid, "sops", sopId);
}

function logRef(uid: string, sopId: string, date: string) {
  return doc(database(), "users", uid, "sops", sopId, "logs", date);
}

function readLocal(): SopTemplate[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(LS_KEY) || "[]");
    return Array.isArray(parsed) ? (parsed as SopTemplate[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(sops: SopTemplate[]) {
  localStorage.setItem(LS_KEY, JSON.stringify(sops));
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function listSops(uid: string | null): Promise<SopTemplate[]> {
  const today = localDateKey();
  if (!uid) {
    return readLocal().map((sop) => resetCompletedIfStale(sop, today));
  }
  try {
    const q = query(collection(database(), "users", uid, "sops"), orderBy("updatedAt", "desc"));
    const snap = await getDocs(q);
    const rows = snap.docs.map((row) => {
      const data = row.data() as Omit<SopTemplate, "id">;
      return resetCompletedIfStale({ id: row.id, ...data }, today);
    });
    writeLocal(rows);
    return rows;
  } catch {
    return readLocal().map((sop) => resetCompletedIfStale(sop, today));
  }
}

function persistLocal(sop: SopTemplate) {
  const rows = readLocal();
  const idx = rows.findIndex((row) => row.id === sop.id);
  if (idx >= 0) rows[idx] = sop;
  else rows.unshift(sop);
  writeLocal(rows);
}

export async function saveSop(uid: string | null, sop: SopTemplate): Promise<SopTemplate> {
  const next = stripUndefined({
    ...sop,
    updatedAt: new Date().toISOString()
  });
  if (!uid) {
    persistLocal(next);
    return next;
  }
  try {
    await setDoc(sopRef(uid, next.id), next, { merge: true });
  } catch {
    /* rules not deployed / offline — keep working from localStorage */
  }
  persistLocal(next);
  return next;
}

export async function deleteSop(uid: string | null, sopId: string) {
  if (!uid) {
    writeLocal(readLocal().filter((row) => row.id !== sopId));
    return;
  }
  try {
    await deleteDoc(sopRef(uid, sopId));
  } catch {
    /* rules not deployed / offline */
  }
  writeLocal(readLocal().filter((row) => row.id !== sopId));
}

export async function toggleSopItem(
  uid: string | null,
  sop: SopTemplate,
  itemId: string,
  completed: boolean
): Promise<SopTemplate> {
  const today = localDateKey();
  const nowIso = new Date().toISOString();
  let next = resetCompletedIfStale(sop, today);
  next = {
    ...next,
    sections: next.sections.map((section) => ({
      ...section,
      items: section.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              completedToday: completed,
              completedAt: completed ? nowIso : undefined
            }
          : item
      )
    })),
    updatedAt: nowIso
  };

  const total = countSopItems(next);
  const completedCount = countCompletedToday(next);
  const completedItemIds = next.sections.flatMap((section) =>
    section.items.filter((item) => item.completedToday).map((item) => item.id)
  );

  if (completedCount === total && total > 0) {
    const prevDate = sop.lastCompletedDate;
    const alreadyToday = prevDate === today;
    next = {
      ...next,
      lastCompletedDate: today,
      streakCount: alreadyToday ? next.streakCount : (next.streakCount || 0) + 1
    };
  }

  await saveSop(uid, next);

  const log: SopCompletionLog = {
    date: today,
    completedCount,
    totalCount: total,
    completedItemIds,
    finishedAt: completedCount === total && total > 0 ? nowIso : undefined
  };

  if (uid) {
    try {
      await setDoc(logRef(uid, next.id, today), log, { merge: true });
    } catch {
      /* offline / rules — local save already done */
    }
  }

  return next;
}
