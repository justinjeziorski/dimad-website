"use client";

import { useUser } from "@/components/auth/UserProvider";

export default function TrialBanner() {
  const { isTrialActive, trialDaysRemaining, planConfig } = useUser();
  if (!isTrialActive) return null;

  const dayLabel = trialDaysRemaining === 1 ? "1 day left" : `${trialDaysRemaining} days left`;

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 12,
        alignItems: "center",
        flexWrap: "wrap",
        padding: "10px 16px",
        background: "rgba(245, 185, 66, 0.12)",
        borderBottom: "1px solid rgba(245, 185, 66, 0.35)",
        color: "#fde68a",
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        fontSize: 13
      }}
    >
      <span>
        <strong style={{ fontWeight: 700 }}>{planConfig?.name || "Premium trial"}</strong>
        <span style={{ opacity: 0.9 }}> · {dayLabel}. No credit card on file.</span>
      </span>
      <a href="/checkout?plan=premium" style={{ color: "#fbbf24", fontWeight: 700, textDecoration: "none" }}>
        Upgrade
      </a>
    </div>
  );
}
