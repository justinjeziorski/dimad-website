import type { CSSProperties } from "react";
import { FEATURE_LABELS, isPaidPlan, isPlanTier, PLANS, type PlanTier } from "@/config/plans";

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const params = await searchParams;
  const requested = params.plan || "";
  const tier: PlanTier | null = isPlanTier(requested) ? requested : null;
  const plan = tier ? PLANS[tier] : null;
  const paid = isPaidPlan(tier);

  return (
    <main style={page}>
      <div style={card}>
        <a href="/" style={brand}>
          dimad
        </a>
        <p style={kicker}>Checkout</p>
        {plan ? (
          <>
            <h1 style={title}>{plan.name}</h1>
            <p style={price}>{plan.price}</p>
            <p style={body}>
              {paid
                ? "Card checkout is not connected yet. This page holds the plan you picked so billing can be attached here."
                : "The 7-day Premium trial does not ask for a card. Your workspace opens from the dashboard."}
            </p>
            <ul style={list}>
              {(Object.keys(FEATURE_LABELS) as (keyof typeof FEATURE_LABELS)[])
                .filter((key) => plan.features[key])
                .map((key) => (
                  <li key={key}>{FEATURE_LABELS[key]}</li>
                ))}
            </ul>
            <p style={fine}>
              AI requests included in this window: {plan.limits.aiRequests.toLocaleString()}. Storage ceiling:{" "}
              {formatBytes(plan.limits.storageBytes)}.
            </p>
          </>
        ) : (
          <>
            <h1 style={title}>Choose a plan</h1>
            <p style={body}>Open checkout with a plan in the link, for example /checkout?plan=premium.</p>
            <ul style={list}>
              <li>
                <a href="/checkout?plan=launch" style={inlineLink}>
                  Launch · $9/mo
                </a>
              </li>
              <li>
                <a href="/checkout?plan=premium" style={inlineLink}>
                  Premium · $39/mo
                </a>
              </li>
              <li>
                <a href="/checkout?plan=sovereign" style={inlineLink}>
                  Sovereign · $199/mo
                </a>
              </li>
            </ul>
          </>
        )}
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 22 }}>
          <a href="/dashboard" style={primary}>
            {paid ? "Back to dashboard" : "Start in the dashboard"}
          </a>
          <a href="/signup" style={secondary}>
            Account
          </a>
        </div>
      </div>
    </main>
  );
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

const page: CSSProperties = {
  minHeight: "100vh",
  margin: 0,
  padding: "48px 16px",
  background:
    "radial-gradient(ellipse 90% 50% at 50% -10%, rgba(56,189,248,0.06), transparent 55%), linear-gradient(180deg, #060911 0%, #0b0e14 55%, #060911 100%)",
  color: "#f8fafc",
  fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif'
};

const card: CSSProperties = {
  maxWidth: 560,
  margin: "0 auto",
  padding: "28px 24px 32px",
  borderRadius: 20,
  background: "linear-gradient(180deg, rgba(255,255,255,0.035), transparent)",
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)"
};

const brand: CSSProperties = { color: "#f5b942", fontWeight: 900, letterSpacing: "0.08em", textDecoration: "none" };
const kicker: CSSProperties = {
  margin: "18px 0 0",
  color: "#94a3b8",
  fontSize: 11,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  fontWeight: 700
};
const title: CSSProperties = { fontSize: 28, margin: "8px 0 0", letterSpacing: "-0.02em" };
const price: CSSProperties = { color: "#fbbf24", fontSize: 18, fontWeight: 700, margin: "8px 0 0" };
const body: CSSProperties = { color: "#94a3b8", lineHeight: 1.55, fontSize: 14 };
const list: CSSProperties = { color: "#e2e8f0", paddingLeft: 18, lineHeight: 1.6, fontSize: 14 };
const fine: CSSProperties = { color: "#64748b", fontSize: 12 };
const inlineLink: CSSProperties = { color: "#fbbf24" };
const primary: CSSProperties = {
  background: "#f59e0b",
  color: "#0f172a",
  fontWeight: 700,
  textDecoration: "none",
  borderRadius: 999,
  padding: "12px 18px",
  fontSize: 14
};
const secondary: CSSProperties = {
  color: "#cbd5e1",
  textDecoration: "none",
  borderRadius: 999,
  padding: "12px 18px",
  fontSize: 14,
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.1)"
};
