"use client";

import { useEffect, useState } from "react";
import FinancesCommandCenter from "@/components/finances/FinancesCommandCenter";
import RevenueExpensesPage from "@/app/dashboard/revenue/expenses/page";
import type { FinancePanel } from "@/lib/finances/nav";

function panelFromLocation(): FinancePanel {
  if (typeof window === "undefined") return "finances";
  const query = new URLSearchParams(window.location.search).get("panel");
  if (query === "expenses") return "expenses";
  try {
    return sessionStorage.getItem("dimad-finance-panel") === "expenses" ? "expenses" : "finances";
  } catch {
    return "finances";
  }
}

/** Revenue lives in the dashboard tab. Command Center and Expenses swap here, without a new URL. */
export default function FinancesWorkspace() {
  const [panel, setPanel] = useState<FinancePanel>("finances");

  useEffect(() => {
    setPanel(panelFromLocation());
    try {
      sessionStorage.removeItem("dimad-finance-panel");
    } catch {
      /* ignore */
    }
    const onPanel = (event: Event) => {
      const detail = (event as CustomEvent<FinancePanel>).detail;
      setPanel(detail === "expenses" ? "expenses" : "finances");
    };
    window.addEventListener("dimad-finance-panel", onPanel);
    return () => window.removeEventListener("dimad-finance-panel", onPanel);
  }, []);

  if (panel === "expenses") return <RevenueExpensesPage embedded />;
  return <FinancesCommandCenter />;
}
