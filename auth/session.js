import { getAuth } from "firebase/auth";

export function getDimadFirebaseApp() {
  const app = typeof window !== "undefined" ? window.DIMAD_FIREBASE?.app : null;
  if (!app) {
    throw new Error("DIMAD Firebase app is not initialized. Load firebase.js first.");
  }
  return app;
}

export function getDimadAuth() {
  const existing = typeof window !== "undefined" ? window.DIMAD_FIREBASE?.auth : null;
  return existing || getAuth(getDimadFirebaseApp());
}

function todayStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function syncDimadLocalUser(user) {
  if (!user) {
    localStorage.removeItem("dimad_user");
    localStorage.removeItem("dimad_aurinko");
    try {
      sessionStorage.removeItem("aurinko_connected");
    } catch {
      /* ignore */
    }
    return;
  }
  let existing = {};
  try {
    existing = JSON.parse(localStorage.getItem("dimad_user") || "{}") || {};
  } catch {
    existing = {};
  }
  const displayName = String(user.displayName || existing.displayName || "").trim();
  const firstName =
    String(existing.firstName || "").trim() ||
    (displayName ? displayName.split(/\s+/)[0] : "") ||
    String(user.email || "").split("@")[0] ||
    "";
  localStorage.setItem(
    "dimad_user",
    JSON.stringify({
      ...existing,
      uid: user.uid,
      email: user.email,
      displayName: displayName || existing.displayName || "",
      name: firstName || existing.name || "",
      firstName: firstName || existing.firstName || "",
      membershipStart: existing.membershipStart || todayStamp()
    })
  );
  try {
    if (typeof window !== "undefined" && typeof window.updateHeaderAccountLabel === "function") {
      window.updateHeaderAccountLabel(firstName);
    }
  } catch {
    /* ignore */
  }
}
