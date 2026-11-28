import {
  mountDailyWelcome,
  unmountDailyWelcome,
  mountHeaderPoints,
  unmountHeaderPoints
} from "@/components/welcome/DailyWelcomeMount";

declare global {
  interface Window {
    __DIMAD_MOUNT_DAILY_WELCOME?: typeof mountDailyWelcome;
    __DIMAD_UNMOUNT_DAILY_WELCOME?: typeof unmountDailyWelcome;
    __DIMAD_MOUNT_HEADER_POINTS?: typeof mountHeaderPoints;
    __DIMAD_UNMOUNT_HEADER_POINTS?: typeof unmountHeaderPoints;
  }
}

if (typeof window !== "undefined") {
  window.__DIMAD_MOUNT_DAILY_WELCOME = mountDailyWelcome;
  window.__DIMAD_UNMOUNT_DAILY_WELCOME = unmountDailyWelcome;
  window.__DIMAD_MOUNT_HEADER_POINTS = mountHeaderPoints;
  window.__DIMAD_UNMOUNT_HEADER_POINTS = unmountHeaderPoints;

  window.addEventListener("dimad:welcome-remount", () => {
    const el = document.getElementById("daily-welcome-root");
    if (el && typeof window.__DIMAD_MOUNT_DAILY_WELCOME === "function") {
      window.__DIMAD_MOUNT_DAILY_WELCOME(el);
    }
  });
}
