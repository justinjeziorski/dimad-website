import type { Firestore } from "firebase-admin/firestore";

export function userRef(db: Firestore, uid: string) {
  return db.collection("users").doc(uid);
}

export function dimWalletRef(db: Firestore, uid: string) {
  return userRef(db, uid).collection("dim").doc("wallet");
}

export function dimMembershipRef(db: Firestore, uid: string) {
  return userRef(db, uid).collection("dim").doc("membership");
}

export function dimClockStateRef(db: Firestore, uid: string) {
  return userRef(db, uid).collection("dim").doc("clockState");
}

export function dimTxnRef(db: Firestore, uid: string, key: string) {
  return userRef(db, uid).collection("dimTransactions").doc(key);
}

export function clockSessionRef(db: Firestore, uid: string, sessionId: string) {
  return userRef(db, uid).collection("clockSessions").doc(sessionId);
}

export function clockDayRef(db: Firestore, uid: string, date: string) {
  return userRef(db, uid).collection("clockDays").doc(date);
}

export function clockMonthRef(db: Firestore, uid: string, ym: string) {
  return userRef(db, uid).collection("clockMonths").doc(ym);
}

export function milestoneClaimRef(db: Firestore, uid: string, key: string) {
  return userRef(db, uid).collection("milestoneClaims").doc(key);
}

export function economyConfigRef(db: Firestore) {
  return db.collection("dimConfig").doc("economy");
}

export function dimTierRef(db: Firestore, tierKey: string) {
  return db.collection("dimTiers").doc(tierKey);
}

export function dimMilestoneRef(db: Firestore, key: string) {
  return db.collection("dimMilestones").doc(key);
}
