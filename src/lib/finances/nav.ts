export type FinancePanel = "finances" | "expenses";

export function financePanelFromPath(path: string): FinancePanel {
  return path.includes("expense") ? "expenses" : "finances";
}

/** Keep Revenue inside the dashboard shell instead of a separate /dashboard/finances URL. */
export function openFinancePanel(panel: FinancePanel) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem("dimad-finance-panel", panel);
  } catch {
    /* ignore */
  }
  const path = window.location.pathname;
  const inSilo = path.startsWith("/dashboard/finances") || path.startsWith("/dashboard/revenue");
  const switchTab = (window as Window & { switchTab?: (id: string) => void }).switchTab;
  if (!inSilo && typeof switchTab === "function") {
    window.dispatchEvent(new CustomEvent("dimad-finance-panel", { detail: panel }));
    switchTab("ent-crm");
    if (window.location.hash !== "#ent-crm") window.location.hash = "ent-crm";
    return;
  }
  const target = panel === "expenses" ? "/dashboard?panel=expenses#ent-crm" : "/dashboard#ent-crm";
  window.location.assign(target);
}

export function goFinances(path: string) {
  openFinancePanel(financePanelFromPath(path));
}
