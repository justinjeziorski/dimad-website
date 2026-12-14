"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import DailyWelcomeModal, {
  type WelcomePhase
} from "@/components/welcome/DailyWelcomeModal";
import OnboardingWelcomeModal from "@/components/welcome/OnboardingWelcomeModal";
import HeaderPointsPill from "@/components/welcome/HeaderPointsPill";
import {
  hasSeenBriefingToday,
  markBriefingSeenToday
} from "@/lib/welcome/pointsSnapshot";

type SyncTone = "syncing" | "ready" | "partial";
type WelcomeMode = "daily" | "onboarding";

type BridgeState = {
  phase: WelcomePhase;
  loadingStatus: string;
  syncStatus: string;
  syncTone: SyncTone;
  progress: number | null;
  needsClockIn: boolean;
  visible: boolean;
  mode: WelcomeMode;
};

const INITIAL: BridgeState = {
  phase: "loading",
  loadingStatus: "Establishing secure gateway session…",
  syncStatus: "",
  syncTone: "syncing",
  progress: null,
  needsClockIn: true,
  visible: true,
  mode: "daily"
};

type Api = {
  setStatus: (text: string) => void;
  setSyncStatus: (status: SyncTone | string, detail?: string) => void;
  setPlatformProgress: (progress: number) => void;
  showReady: (opts?: { needsClockIn?: boolean; force?: boolean; mode?: WelcomeMode }) => void;
  reopen: () => void;
  finish: () => void;
  setNeedsClockIn: (v: boolean) => void;
};

declare global {
  interface Window {
    __DIMAD_DAILY_WELCOME?: Api;
    __DIMAD_WELCOME_BOOT?: {
      phase?: WelcomePhase;
      needsClockIn?: boolean;
      force?: boolean;
      mode?: WelcomeMode;
    };
    DIMAD_WELCOME?: {
      enter?: () => void;
      finish?: () => void;
      needsClockIn?: boolean;
      active?: boolean;
      ready?: boolean;
      completeOnboardingWelcome?: () => void | Promise<void>;
    };
  }
}

function readBootState(): BridgeState {
  const boot = typeof window !== "undefined" ? window.__DIMAD_WELCOME_BOOT : null;
  const mode = boot?.mode === "onboarding" ? "onboarding" : "daily";
  if (boot?.phase === "briefing") {
    return {
      ...INITIAL,
      phase: "briefing",
      visible: true,
      needsClockIn: boot.needsClockIn ?? true,
      progress: 1,
      loadingStatus: "Ready",
      syncStatus: "All systems synced",
      syncTone: "ready",
      mode
    };
  }
  return { ...INITIAL, mode };
}

function DailyWelcomeBridge() {
  const [state, setState] = useState<BridgeState>(() => readBootState());

  const hideLocal = useCallback(() => {
    markBriefingSeenToday();
    setState((s) => ({ ...s, phase: "leaving", visible: false }));
  }, []);

  const finish = useCallback(() => {
    hideLocal();
    try {
      window.DIMAD_WELCOME?.finish?.();
    } catch {
      document.body.classList.remove("welcome-locked", "welcome-cinematic", "is-briefing-ready");
    }
  }, [hideLocal]);

  const completeOnboarding = useCallback(
    async (opts: { clockIn: boolean }) => {
      try {
        await window.DIMAD_WELCOME?.completeOnboardingWelcome?.();
      } catch {
        /* ignore */
      }
      try {
        sessionStorage.removeItem("dimad_onboarding_welcome");
      } catch {
        /* ignore */
      }
      hideLocal();
      if (opts.clockIn) {
        try {
          window.DIMAD_WELCOME?.enter?.();
          return;
        } catch {
          /* fall through */
        }
      }
      try {
        window.DIMAD_WELCOME?.finish?.();
      } catch {
        document.body.classList.remove("welcome-locked", "welcome-cinematic", "is-briefing-ready");
      }
    },
    [hideLocal]
  );

  const onClockIn = useCallback(() => {
    hideLocal();
    try {
      window.DIMAD_WELCOME?.enter?.();
    } catch {
      finish();
    }
  }, [finish, hideLocal]);

  useEffect(() => {
    const api: Api = {
      setStatus(text) {
        setState((s) => ({ ...s, loadingStatus: text || s.loadingStatus }));
        const el = document.getElementById("welcome-loading-status");
        if (el) el.textContent = text;
      },
      setSyncStatus(status, detail) {
        const tone: SyncTone =
          status === "ready" || status === "partial" || status === "syncing"
            ? status
            : "syncing";
        setState((s) => ({
          ...s,
          syncTone: tone,
          syncStatus:
            detail ||
            (tone === "ready"
              ? "All systems synced"
              : tone === "partial"
                ? "Metrics partially synced"
                : "Synchronizing Dashboard…")
        }));
      },
      setPlatformProgress(progress) {
        if (typeof progress !== "number") return;
        setState((s) => ({ ...s, progress }));
      },
      setNeedsClockIn(v) {
        setState((s) => ({ ...s, needsClockIn: !!v }));
      },
      showReady(opts) {
        const force = !!opts?.force;
        const mode = opts?.mode === "onboarding" ? "onboarding" : "daily";
        const needs =
          opts?.needsClockIn != null
            ? !!opts.needsClockIn
            : !!window.DIMAD_WELCOME?.needsClockIn;
        if (mode === "daily" && !force && hasSeenBriefingToday() && !needs) {
          finish();
          return;
        }
        document.body.classList.add("welcome-cinematic");
        document.body.classList.add("welcome-locked");
        setState((s) => ({
          ...s,
          visible: true,
          phase: "briefing",
          needsClockIn: needs,
          mode,
          progress: s.progress == null ? 1 : s.progress
        }));
        const gate = document.getElementById("dimad-welcome-gate");
        if (gate) {
          gate.classList.add("is-ready");
          // Stay busy until DailyWelcomeModal finishes hydrating real briefing data.
          gate.setAttribute("aria-busy", "true");
        }
      },
      reopen() {
        document.body.classList.add("welcome-locked", "welcome-cinematic", "is-briefing-ready");
        const gate = document.getElementById("dimad-welcome-gate");
        if (window.DIMAD_WELCOME) {
          window.DIMAD_WELCOME.active = true;
          window.DIMAD_WELCOME.ready = true;
        }
        setState({
          ...INITIAL,
          phase: "briefing",
          visible: true,
          needsClockIn: !!window.DIMAD_WELCOME?.needsClockIn,
          progress: 1,
          loadingStatus: "Ready",
          syncStatus: "All systems synced",
          syncTone: "ready",
          mode: "daily"
        });
        if (gate) {
          gate.classList.remove("is-leaving");
          gate.classList.add("is-ready");
          gate.setAttribute("aria-busy", "false");
        }
        try {
          delete window.__DIMAD_WELCOME_BOOT;
        } catch {
          /* ignore */
        }
      },
      finish
    };

    window.__DIMAD_DAILY_WELCOME = api;
    return () => {
      if (window.__DIMAD_DAILY_WELCOME === api) {
        delete window.__DIMAD_DAILY_WELCOME;
      }
    };
  }, [finish]);

  if (!state.visible) return null;

  if (state.mode === "onboarding") {
    return (
      <OnboardingWelcomeModal
        phase={state.phase}
        loadingStatus={state.loadingStatus}
        onComplete={(opts) => {
          void completeOnboarding(opts);
        }}
      />
    );
  }

  return (
    <DailyWelcomeModal
      phase={state.phase}
      loadingStatus={state.loadingStatus}
      syncStatus={state.syncStatus}
      syncTone={state.syncTone}
      progress={state.progress}
      needsClockIn={state.needsClockIn}
      onClockIn={onClockIn}
      onDismiss={finish}
    />
  );
}

const welcomeRoots = new WeakMap<Element, Root>();
const headerRoots = new WeakMap<Element, Root>();

export function mountDailyWelcome(el: HTMLElement): void {
  if (!el) return;
  let root = welcomeRoots.get(el);
  if (!root) {
    root = createRoot(el);
    welcomeRoots.set(el, root);
  }
  root.render(<DailyWelcomeBridge />);
}

export function unmountDailyWelcome(el: HTMLElement): void {
  const root = welcomeRoots.get(el);
  if (!root) return;
  root.unmount();
  welcomeRoots.delete(el);
}

export function mountHeaderPoints(el: HTMLElement): void {
  if (!el) return;
  let root = headerRoots.get(el);
  if (!root) {
    root = createRoot(el);
    headerRoots.set(el, root);
  }
  root.render(<HeaderPointsPill />);
}

export function unmountHeaderPoints(el: HTMLElement): void {
  const root = headerRoots.get(el);
  if (!root) return;
  root.unmount();
  headerRoots.delete(el);
}

export default DailyWelcomeBridge;
