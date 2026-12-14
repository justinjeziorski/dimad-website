/**
 * Trial banner and access wall for the static dashboard.
 * Access checks match src/lib/users/access.ts.
 */
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "/firebase.js";
import { hasActiveAccess, isTrialActive, needsOnboarding, profileFromData, trialDaysRemaining } from "/auth/profile.js";

let bannerEl = null;
let wallEl = null;

function ensureBanner() {
  if (bannerEl) return bannerEl;
  bannerEl = document.createElement("div");
  bannerEl.id = "dimad-trial-banner";
  bannerEl.className = "px-4 py-2.5 text-[12px] text-amber-100 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between gap-3 flex-wrap";
  const header = document.querySelector(".dimad-app-root > header");
  if (header) header.insertAdjacentElement("afterend", bannerEl);
  else document.body.prepend(bannerEl);
  return bannerEl;
}

function hideBanner() {
  if (bannerEl) bannerEl.hidden = true;
}

function showBanner(profile) {
  const banner = ensureBanner();
  const days = trialDaysRemaining(profile);
  const label = days === 1 ? "1 day left" : `${days} days left`;
  banner.hidden = false;
  banner.innerHTML = "";
  const text = document.createElement("span");
  text.textContent = `Premium trial · ${label}. No credit card on file.`;
  const link = document.createElement("a");
  link.href = "/checkout?plan=premium";
  link.className = "text-amber-300 font-semibold hover:text-amber-200";
  link.textContent = "Upgrade";
  banner.append(text, link);
}

function hideWall() {
  if (wallEl) wallEl.remove();
  wallEl = null;
}

function showWall(profile) {
  hideWall();
  const gate = document.getElementById("dimad-welcome-gate");
  if (gate) gate.style.display = "none";
  const pastDue = profile.subscriptionStatus === "past_due";
  wallEl = document.createElement("div");
  wallEl.id = "dimad-access-wall";
  wallEl.style.cssText = "position:fixed;inset:0;z-index:6000;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(6,9,17,0.94);color:#f8fafc;font-family:Inter,ui-sans-serif,system-ui,sans-serif;";
  const title = pastDue ? "Payment past due" : profile.subscriptionStatus === "trialing" ? "Your 7-day Premium trial has ended" : "Your membership is paused";
  const body = pastDue
    ? "Update billing to open the workspace again."
    : "Choose Launch, Premium, or Sovereign to keep your workspace.";
  wallEl.innerHTML = `
    <div style="max-width:440px;width:100%">
      <p style="margin:0;color:#fbbf24;font-size:11px;letter-spacing:0.14em;text-transform:uppercase;font-weight:700">dimad</p>
      <h1 style="font-size:28px;margin:10px 0 8px">${title}</h1>
      <p style="color:#94a3b8;line-height:1.5">${body}</p>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:18px">
        <a href="/checkout?plan=launch" style="display:block;text-align:center;background:#f59e0b;color:#0f172a;font-weight:700;text-decoration:none;border-radius:999px;padding:12px 16px">Launch · $9/mo</a>
        <a href="/checkout?plan=premium" style="display:block;text-align:center;background:#f59e0b;color:#0f172a;font-weight:700;text-decoration:none;border-radius:999px;padding:12px 16px">Premium · $39/mo</a>
        <a href="/checkout?plan=sovereign" style="display:block;text-align:center;background:#f59e0b;color:#0f172a;font-weight:700;text-decoration:none;border-radius:999px;padding:12px 16px">Sovereign · $199/mo</a>
      </div>
    </div>`;
  document.body.append(wallEl);
}

function render(profile) {
  if (!hasActiveAccess(profile)) {
    hideBanner();
    showWall(profile);
    return;
  }
  hideWall();
  if (isTrialActive(profile)) showBanner(profile);
  else hideBanner();
}

onAuthStateChanged(auth, (user) => {
  if (!user) return;
  onSnapshot(doc(db, "users", user.uid), (snap) => {
    if (!snap.exists()) {
      window.location.replace("/signup");
      return;
    }
    const profile = profileFromData(user.uid, snap.data());
    if (needsOnboarding(profile)) {
      window.location.replace("/signup");
      return;
    }
    render(profile);
  });
});
