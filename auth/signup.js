import {
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updateProfile
} from "firebase/auth";
import { auth } from "/firebase.js";
import { COUNTRIES } from "/auth/countries.js";
import { syncDimadLocalUser } from "/auth/session.js";
import { destinationForPlan, ensureUserProfile, readAccountState, saveOnboarding } from "/auth/profile.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESET_SENT = "If an account exists for that email, we’ve sent a password reset link. Check your inbox and spam folder.";
/** Web client from the Firebase Google provider (same project as firebase.js). */
const GOOGLE_CLIENT_ID = "123269277660-j2td44f881rkceb9emh1l45o434ckat5.apps.googleusercontent.com";

const PASSWORD_RULES = [
  { id: "length", label: "At least 10 characters", test: (password) => password.length >= 10 },
  { id: "upper", label: "1 capital letter", test: (password) => /[A-Z]/.test(password) },
  { id: "special", label: "1 special character", test: (password) => /[^A-Za-z0-9]/.test(password) },
  { id: "match", label: "Passwords match", test: (password, confirm) => password.length > 0 && password === confirm }
];

let method = "password";
let currentUser = null;
let authReady = false;
let pendingGoogle = false;
let settleTask = null;
let authGen = 0;

function $(id) {
  return document.getElementById(id);
}

function showPanel(name) {
  for (const panel of ["panel-login", "panel-reset", "panel-signup"]) {
    $(panel).classList.toggle("hidden", panel !== `panel-${name}`);
  }
}

function setError(id, message) {
  const el = $(id);
  if (!el) return;
  el.textContent = message || "";
  el.classList.toggle("hidden", !message);
  if (message) el.scrollIntoView({ block: "nearest" });
}

function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  button.setAttribute("aria-busy", busy ? "true" : "false");
  button.querySelector(".btn-spin")?.classList.toggle("hidden", !busy);
}

function splitName(displayName) {
  const parts = String(displayName || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function providerMethod(user) {
  const ids = (user?.providerData || []).map((entry) => entry.providerId);
  if (ids.includes("google.com")) return "google";
  if (ids.includes("password")) return "password";
  return "password";
}

function showStage(stage) {
  for (let step = 1; step <= 3; step += 1) {
    $(`stage-${step}`).classList.toggle("hidden", step !== stage);
    const pip = document.querySelector(`[data-step="${step}"]`);
    const state = step < stage ? "done" : step === stage ? "current" : "upcoming";
    pip.dataset.state = state;
    pip.className = stepClass(state);
  }
  $("signup-step-label").textContent = `Step ${stage} of 3`;
  syncPasswordFields();
}

function stepClass(state) {
  const base = "rounded-full px-2 py-1.5 text-center text-[10px] font-semibold ring-1";
  if (state === "current") return `${base} bg-amber-500/15 text-amber-200 ring-amber-500/40`;
  if (state === "done") return `${base} bg-white/[0.05] text-slate-200 ring-white/15`;
  return `${base} text-slate-500 ring-white/10`;
}

function syncPasswordFields() {
  const show = method === "password" && !currentUser;
  $("password-fields").classList.toggle("hidden", !show);
  const email = $("signup-email");
  const lockEmail = method === "google" && Boolean(currentUser?.email);
  email.readOnly = lockEmail;
  email.classList.toggle("opacity-70", lockEmail);
}

function prefillFromUser(user) {
  if (!user) return;
  method = providerMethod(user);
  const names = splitName(user.displayName);
  if (names.firstName && !$("first-name").value) $("first-name").value = names.firstName;
  if (names.lastName && !$("last-name").value) $("last-name").value = names.lastName;
  if (user.email) $("signup-email").value = user.email;
  syncPasswordFields();
  $("signup-signout").classList.toggle("hidden", !user);
}

function paintPasswordRules() {
  const password = $("signup-password").value;
  const confirm = $("signup-confirm").value;
  for (const rule of PASSWORD_RULES) {
    const item = document.querySelector(`[data-rule="${rule.id}"]`);
    const ok = rule.test(password, confirm);
    item.textContent = `${ok ? "✓" : "○"} ${rule.label}`;
    item.className = ok ? "text-emerald-400" : "text-slate-500";
  }
}

function passwordReady() {
  const password = $("signup-password").value;
  const confirm = $("signup-confirm").value;
  return PASSWORD_RULES.every((rule) => rule.test(password, confirm));
}

function selectedIntents() {
  return [...document.querySelectorAll('input[name="intent"]:checked')].map((input) => input.value);
}

function validateStage2() {
  const first = $("first-name").value.trim();
  const last = $("last-name").value.trim();
  const email = $("signup-email").value.trim();
  const country = $("country").value;
  if (!first || !last) return "Enter your first and last name.";
  if (!EMAIL_RE.test(email)) return "Enter a valid email address.";
  if (!country) return "Choose your country of origin.";
  if (!$("accept-terms").checked) return "Agree to the Terms of Service and Privacy Policy to continue.";
  if (method === "password" && !currentUser && !passwordReady()) return "Meet every password requirement before continuing.";
  return "";
}

function validateStage3() {
  if (!selectedIntents().length) return "Choose at least one reason you're here.";
  if (!$("industry").value) return "Choose the industry that fits you best.";
  if (!$("heard-about").value) return "Tell us how you heard about dimad.";
  return "";
}

function fillCountries() {
  const select = $("country");
  for (const [name] of COUNTRIES) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    select.append(option);
  }
}

async function finishAccount(event) {
  event.preventDefault();
  const stage2Error = validateStage2();
  const stage3Error = validateStage3();
  setError("signup-error", stage2Error || stage3Error);
  if (stage2Error || stage3Error) return;

  const button = $("stage3-submit");
  setBusy(button, true);
  const first = $("first-name").value.trim();
  const last = $("last-name").value.trim();
  const email = $("signup-email").value.trim();
  const displayName = `${first} ${last}`.trim();
  const industry = $("industry").value;
  const industryOther = industry === "Other" ? $("industry-other").value.trim() || null : null;

  try {
    let user = currentUser;
    if (method === "password") {
      if (user && user.email && user.email.toLowerCase() !== email.toLowerCase()) {
        setError("signup-error", `You're signed in as ${user.email}. Sign out to create a different account.`);
        setBusy(button, false);
        return;
      }
      if (!user) {
        const cred = await createUserWithEmailAndPassword(auth, email, $("signup-password").value);
        user = cred.user;
        currentUser = user;
      }
    }
    if (!user) {
      setError("signup-error", "Sign in with Google or email before creating the account.");
      setBusy(button, false);
      return;
    }

    await updateProfile(user, { displayName });
    await ensureUserProfile(user);
    const now = Date.now();
    await saveOnboarding(user.uid, {
      email: user.email || email,
      displayName,
      onboarding: {
        firstName: first,
        lastName: last,
        country: $("country").value,
        acceptedTermsAt: now,
        intents: selectedIntents(),
        industry,
        industryOther,
        heardAbout: $("heard-about").value,
        authProvider: method === "google" ? "google" : "password",
        completedAt: now,
        welcomeCompletedAt: null
      }
    });
    try {
      sessionStorage.setItem("dimad_onboarding_welcome", "1");
    } catch {
      /* ignore */
    }
    try {
      const token = await user.getIdToken(true);
      await fetch("/api/membership/profile-number", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {
      /* profile # is backfilled by admin list if this fails */
    }
    syncDimadLocalUser(user);
    window.location.replace(destinationForPlan());
  } catch (err) {
    const code = err?.code || "";
    if (code === "auth/email-already-in-use") {
      routeExistingEmail(email, ["password"]);
    } else if (code === "auth/weak-password") {
      setError("signup-error", "Use a stronger password: 10 characters, 1 capital letter, and 1 special character.");
    } else if (code === "auth/invalid-email") {
      setError("signup-error", "Enter a valid email address.");
    } else {
      setError("signup-error", err?.message || "Could not create the account.");
    }
    setBusy(button, false);
  }
}

async function enterApp(user) {
  await ensureUserProfile(user);
  syncDimadLocalUser(user);
  window.location.replace(destinationForPlan());
}

function showExistingSignIn(email, message) {
  showPanel("login");
  if (email) $("auth-email").value = email;
  const notice = $("auth-notice");
  notice.textContent = message;
  notice.classList.remove("hidden");
  setError("auth-error", "");
  $("auth-password").focus();
}

async function registeredMethods(email) {
  try {
    const methods = await fetchSignInMethodsForEmail(auth, email);
    return Array.isArray(methods) ? methods : [];
  } catch {
    return [];
  }
}

/** Send an already-registered email to sign-in. Does not create an auth user. */
function routeExistingEmail(email, methods) {
  const usesGoogle = methods.includes("google.com");
  const usesPassword = methods.includes("password");
  if (usesGoogle && !usesPassword) {
    showPanel("signup");
    showStage(1);
    setError(
      "signup-error",
      `${email} already uses Google. Continue with Google to open that account. A second account will not be created.`
    );
    return;
  }
  showExistingSignIn(
    email,
    `${email} already has an account. Sign in with your password to open it. A second account will not be created.`
  );
}

function googleUser(user) {
  return user && providerMethod(user) === "google" ? user : null;
}

/**
 * A finished dimad profile opens that account.
 * Anyone else continues create-account on the same Google uid.
 */
function settleGoogleAccount(user) {
  if (!user) return Promise.resolve();
  if (settleTask) return settleTask;
  pendingGoogle = false;
  settleTask = (async () => {
    currentUser = user;
    method = "google";
    try {
      const state = await readAccountState(user.uid);
      if (state.exists && !state.needsOnboarding) {
        await enterApp(user);
        return;
      }
      prefillFromUser(user);
      showPanel("signup");
      showStage(2);
    } catch (err) {
      prefillFromUser(user);
      showPanel("signup");
      showStage(2);
      setError("signup-error", err?.message || "We signed you in with Google. Finish creating the account to continue.");
    } finally {
      settleTask = null;
    }
  })();
  return settleTask;
}

function loadGoogleIdentity() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector("script[data-dimad-gis]");
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Google sign-in failed to load.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.dataset.dimadGis = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Google sign-in failed to load."));
    document.head.append(script);
  });
}

function explainGoogleAuthError(err) {
  const code = err?.code || "";
  const message = String(err?.message || err?.type || "");
  if (code === "auth/unauthorized-domain") return "This domain is not authorized for Google sign-in yet.";
  if (code === "auth/operation-not-allowed") return "Google sign-in is not enabled for this project yet.";
  if (code === "auth/account-exists-with-different-credential") {
    return err?.customData?.email
      ? `${err.customData.email} already has a password account. Sign in with email. Google will not create a second account.`
      : "That email already has a password account. Sign in with email. Google will not create a second account.";
  }
  if (/origin_mismatch/i.test(message)) {
    return "Google needs this site added as an authorized JavaScript origin (http://localhost:3000 and https://dimad.co) in the Cloud Console OAuth client.";
  }
  if (/cancelled|popup_closed/i.test(message)) return "";
  return message || "Google sign-in failed.";
}

async function finishGoogleIdToken(idToken) {
  const credential = GoogleAuthProvider.credential(idToken);
  const result = await signInWithCredential(auth, credential);
  await settleGoogleAccount(result.user);
}

async function consumeGoogleRedirectToken() {
  let idToken = "";
  try {
    idToken = sessionStorage.getItem("dimad_google_id_token") || "";
    sessionStorage.removeItem("dimad_google_id_token");
    sessionStorage.removeItem("dimad_google_next");
  } catch {
    idToken = "";
  }
  if (!idToken) return false;
  pendingGoogle = true;
  try {
    await finishGoogleIdToken(idToken);
    return true;
  } catch (err) {
    pendingGoogle = false;
    const message = explainGoogleAuthError(err);
    if (message) {
      showPanel("login");
      setError("auth-error", message);
    }
    return true;
  }
}

/**
 * Full-page Google redirect → /auth/google → back to login with an ID token.
 * Avoids the blank accounts.google.com/gsi/transform popup.
 */
async function startGoogleSignIn(button, errorId) {
  setError(errorId, "");
  setBusy(button, true);
  pendingGoogle = true;
  try {
    if (googleUser(currentUser)) {
      await settleGoogleAccount(currentUser);
      return;
    }
    await loadGoogleIdentity();
    const loginUri = `${location.origin}/auth/google`;
    const state = JSON.stringify({
      next: `${location.pathname}${location.search}` || "/login.html"
    });
    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      ux_mode: "redirect",
      login_uri: loginUri,
      state,
      auto_select: false,
      context: "signin",
      itp_support: true
    });

    const host = document.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;";
    document.body.append(host);
    window.google.accounts.id.renderButton(host, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "signin_with",
      shape: "rectangular",
      width: 280
    });

    const clickRendered = () => {
      const target =
        host.querySelector("div[role='button']") ||
        host.querySelector("button") ||
        host.querySelector("[data-idom-class]");
      if (!target) return false;
      target.click();
      return true;
    };

    let attempts = 0;
    while (attempts < 40 && !clickRendered()) {
      attempts += 1;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (attempts >= 40) {
      throw new Error("Google sign-in button failed to start. Refresh and try again.");
    }
    // Page navigates away to Google. Keep the button busy until then.
  } catch (err) {
    pendingGoogle = false;
    const code = err?.code || "";
    if (code === "auth/account-exists-with-different-credential") {
      showExistingSignIn(err?.customData?.email || "", explainGoogleAuthError(err));
    } else {
      const message = explainGoogleAuthError(err);
      if (message) setError(errorId, message);
    }
    setBusy(button, false);
  }
}

function renderSession(user) {
  const hint = $("session-hint");
  if (!user) {
    hint.classList.add("hidden");
    return;
  }
  hint.classList.remove("hidden");
  $("session-hint-text").textContent = `You're signed in as ${user.email || "your account"}.`;
}

export function initAuthPage() {
  fillCountries();
  paintPasswordRules();
  const params = new URLSearchParams(location.search);
  const startSignup = location.pathname === "/signup" || params.get("mode") === "signup" || params.has("plan");
  if (params.get("google") === "1") {
    consumeGoogleRedirectToken().finally(() => {
      try {
        const url = new URL(location.href);
        url.searchParams.delete("google");
        history.replaceState({}, "", url.pathname + url.search + url.hash);
      } catch {
        /* ignore */
      }
    });
  }

  $("auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("auth-email").value.trim();
    const password = $("auth-password").value;
    setError("auth-error", "");
    if (!email || !password) return;
    $("auth-notice").classList.add("hidden");
    const button = $("login-submit");
    setBusy(button, true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      currentUser = cred.user;
      const state = await readAccountState(cred.user.uid);
      if (state.needsOnboarding) {
        prefillFromUser(cred.user);
        if (!$("signup-email").value) $("signup-email").value = email;
        showPanel("signup");
        showStage(2);
        setBusy(button, false);
        return;
      }
      await enterApp(cred.user);
    } catch (err) {
      const code = err?.code || "";
      if (code === "auth/invalid-credential" || code === "auth/user-not-found" || code === "auth/wrong-password" || code === "auth/invalid-login-credentials") {
        setError("auth-error", "Email or password is incorrect.");
      } else if (code === "auth/too-many-requests") {
        setError("auth-error", "Too many attempts. Wait a few minutes and try again.");
      } else if (code === "auth/invalid-email") {
        setError("auth-error", "Enter a valid email address.");
      } else {
        setError("auth-error", err?.message || "Could not sign in.");
      }
      setBusy(button, false);
    }
  });

  $("forgot-password").addEventListener("click", () => {
    $("reset-email").value = $("auth-email").value.trim();
    setError("reset-error", "");
    $("reset-success").classList.add("hidden");
    showPanel("reset");
    $("reset-email").focus();
  });

  $("reset-back").addEventListener("click", () => {
    showPanel("login");
  });

  $("reset-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("reset-email").value.trim();
    const button = $("reset-submit");
    setError("reset-error", "");
    $("reset-success").classList.add("hidden");
    if (!email) {
      setError("reset-error", "Enter the email on your account.");
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setError("reset-error", "Enter a valid email address.");
      return;
    }
    setBusy(button, true);
    try {
      await sendPasswordResetEmail(auth, email);
      $("reset-success").textContent = RESET_SENT;
      $("reset-success").classList.remove("hidden");
    } catch (err) {
      const code = err?.code || "";
      if (code === "auth/user-not-found") {
        $("reset-success").textContent = RESET_SENT;
        $("reset-success").classList.remove("hidden");
      } else if (code === "auth/invalid-email") {
        setError("reset-error", "Enter a valid email address.");
      } else if (code === "auth/too-many-requests") {
        setError("reset-error", "Too many attempts. Wait a few minutes and try again.");
      } else {
        setError("reset-error", "We couldn't send the reset email. Try again in a moment.");
      }
    } finally {
      setBusy(button, false);
    }
  });

  $("open-signup").addEventListener("click", async () => {
    setError("signup-error", "");
    if (currentUser) {
      const state = await readAccountState(currentUser.uid);
      if (state.exists && !state.needsOnboarding) {
        showExistingSignIn(
          currentUser.email || "",
          "You're already signed in. Continue opens this account. Create account will not make a second one."
        );
        return;
      }
    }
    const typed = $("auth-email").value.trim();
    showPanel("signup");
    showStage(currentUser && providerMethod(currentUser) === "google" ? 2 : 1);
    if (typed && !$("signup-email").value) $("signup-email").value = typed;
    prefillFromUser(currentUser);
  });

  $("signup-back-login").addEventListener("click", () => showPanel("login"));
  $("signup-signout").addEventListener("click", async () => {
    await signOut(auth);
    currentUser = null;
    method = "password";
    syncPasswordFields();
    $("signup-signout").classList.add("hidden");
    showPanel("login");
  });

  $("session-signout").addEventListener("click", async () => {
    await signOut(auth);
    currentUser = null;
    renderSession(null);
  });

  $("session-continue").addEventListener("click", async () => {
    if (!currentUser) return;
    const state = await readAccountState(currentUser.uid);
    if (state.needsOnboarding) {
      prefillFromUser(currentUser);
      showPanel("signup");
      showStage(2);
      return;
    }
    await enterApp(currentUser);
  });

  const policyDocs = {
    terms: {
      file: "/landing/legal/terms.html",
      title: "Terms of Service",
      meta: "Justin Jeziorski, d/b/a dimad · Effective November 30, 2026 · Last updated December 24, 2026"
    },
    privacy: {
      file: "/landing/legal/privacy.html",
      title: "Privacy Policy",
      meta: "Justin Jeziorski, d/b/a dimad · Effective November 30, 2026 · Last updated December 24, 2026"
    }
  };

  function closePolicyModal() {
    const modal = $("policy-modal");
    if (!modal) return;
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    document.body.style.overflow = "";
  }

  async function openPolicyModal(id) {
    const doc = policyDocs[id];
    const modal = $("policy-modal");
    const title = $("policy-modal-title");
    const meta = $("policy-modal-meta");
    const body = $("policy-modal-body");
    if (!doc || !modal || !title || !meta || !body) return;
    title.textContent = doc.title;
    meta.textContent = doc.meta;
    body.textContent = "Loading…";
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    document.body.style.overflow = "hidden";
    try {
      const res = await fetch(doc.file, { cache: "no-cache" });
      if (!res.ok) throw new Error("missing");
      body.innerHTML = await res.text();
      body.scrollTop = 0;
    } catch (_) {
      body.textContent = "This document could not be loaded. Email admin@dimad.co.";
    }
  }

  $("open-terms").addEventListener("click", () => openPolicyModal("terms"));
  $("open-privacy").addEventListener("click", () => openPolicyModal("privacy"));
  $("policy-close").addEventListener("click", closePolicyModal);
  $("policy-modal").addEventListener("click", (event) => {
    if (event.target === $("policy-modal")) closePolicyModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("policy-modal").classList.contains("hidden")) closePolicyModal();
  });

  $("google-signin").addEventListener("click", () => startGoogleSignIn($("google-signin"), "signup-error"));
  $("login-google").addEventListener("click", () => startGoogleSignIn($("login-google"), "auth-error"));

  $("email-continue").addEventListener("click", async () => {
    setError("signup-error", "");
    if (currentUser && providerMethod(currentUser) === "google") {
      await settleGoogleAccount(currentUser, null);
      return;
    }
    method = "password";
    syncPasswordFields();
    showStage(2);
  });

  $("stage-2").addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = validateStage2();
    setError("signup-error", message);
    if (message) return;
    if (method === "password" && !currentUser) {
      const email = $("signup-email").value.trim();
      const methods = await registeredMethods(email);
      if (methods.length) {
        routeExistingEmail(email, methods);
        return;
      }
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, $("signup-password").value);
        currentUser = cred.user;
      } catch (err) {
        const code = err?.code || "";
        if (code === "auth/email-already-in-use") {
          routeExistingEmail(email, ["password"]);
          return;
        }
        if (code === "auth/weak-password") {
          setError("signup-error", "Use a stronger password: 10 characters, 1 capital letter, and 1 special character.");
          return;
        }
        if (code === "auth/invalid-email") {
          setError("signup-error", "Enter a valid email address.");
          return;
        }
        setError("signup-error", err?.message || "Could not create the account.");
        return;
      }
    }
    if (currentUser) {
      const state = await readAccountState(currentUser.uid);
      if (state.exists && !state.needsOnboarding) {
        await enterApp(currentUser);
        return;
      }
    }
    showStage(3);
  });

  $("stage2-back").addEventListener("click", () => {
    setError("signup-error", "");
    showStage(1);
  });

  $("stage3-back").addEventListener("click", () => {
    setError("signup-error", "");
    showStage(2);
  });

  $("stage-3").addEventListener("submit", finishAccount);
  $("signup-password").addEventListener("input", paintPasswordRules);
  $("signup-confirm").addEventListener("input", paintPasswordRules);
  $("industry").addEventListener("change", () => {
    $("industry-other-wrap").classList.toggle("hidden", $("industry").value !== "Other");
  });

  onAuthStateChanged(auth, async (user) => {
    const gen = ++authGen;
    currentUser = user;
    renderSession(user);
    if (!authReady) {
      authReady = true;
      if (user) {
        const state = await readAccountState(user.uid);
        if (gen !== authGen) return;
        if (pendingGoogle && googleUser(user)) {
          await settleGoogleAccount(user);
          return;
        }
        if (state.needsOnboarding) {
          prefillFromUser(user);
          showPanel("signup");
          showStage(2);
          return;
        }
        if (startSignup) window.location.replace(destinationForPlan());
        return;
      }
      if (gen !== authGen) return;
      if (startSignup) {
        showPanel("signup");
        showStage(1);
      }
      return;
    }
    if (pendingGoogle && googleUser(user)) {
      await settleGoogleAccount(user);
      return;
    }
    if (user) prefillFromUser(user);
  });
}
