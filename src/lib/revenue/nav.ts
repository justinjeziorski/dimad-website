import { financePanelFromPath, openFinancePanel } from "@/lib/finances/nav";

/** Stay on the dashboard Revenue tab instead of opening a separate revenue URL. */
export function goRevenue(path: string) {
  openFinancePanel(financePanelFromPath(path));
}
