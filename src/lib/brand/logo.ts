"use client";

import { doc, getDoc } from "firebase/firestore";
import { getClientDb } from "@/lib/firebase/client";
import { DIMAD_LOGO_DOC_ID, dimadLogoRecord, type DimadLogoRecord } from "@/lib/brand/logoRecord";

/**
 * Read the Dimad logo from Firestore. Falls back to the in-app vector
 * when the document is missing or the client is offline.
 */
export async function fetchDimadLogo(): Promise<DimadLogoRecord> {
  const fallback = dimadLogoRecord();
  try {
    const snap = await getDoc(doc(getClientDb(), "brand", DIMAD_LOGO_DOC_ID));
    if (!snap.exists()) return fallback;
    const data = snap.data();
    return {
      ...fallback,
      name: String(data.name || fallback.name),
      accessibleName: String(data.accessibleName || fallback.accessibleName),
      gold: String(data.gold || fallback.gold),
      navy: String(data.navy || fallback.navy),
      svg: String(data.svg || fallback.svg)
    };
  } catch {
    return fallback;
  }
}
