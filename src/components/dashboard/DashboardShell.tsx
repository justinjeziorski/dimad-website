"use client";

import { useEffect, useState, type ReactNode } from "react";

export default function DashboardShell({
  kicker,
  title,
  subtitle,
  actions,
  children
}: {
  kicker: string;
  title: string;
  subtitle: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => {
    setEmbedded(window.parent !== window);
  }, []);

  return (
    <main
      style={{
        minHeight: embedded ? undefined : "100vh",
        margin: 0,
        background: embedded
          ? "transparent"
          : "radial-gradient(ellipse 90% 50% at 50% -10%, rgba(56,189,248,0.06), transparent 55%), linear-gradient(180deg, #0b0e14 0%, #0f141c 55%, #0b0e14 100%)",
        color: "#f8fafc",
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        padding: embedded ? "16px 16px 28px" : "28px 20px 48px"
      }}
    >
      <div style={{ maxWidth: 1120, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 18 }}>
          <div>
            <p
              style={{
                margin: 0,
                fontSize: 10,
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: "rgba(245,158,11,0.9)",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: 8
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 999,
                  background: "rgba(251,191,36,0.9)",
                  boxShadow: "0 0 8px rgba(251,191,36,0.35)",
                  display: "inline-block"
                }}
              />
              {kicker}
            </p>
            <h1
              style={{
                margin: "8px 0 6px",
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: "-0.01em",
                color: "#f8fafc"
              }}
            >
              {title}
            </h1>
            <p style={{ margin: 0, color: "#94a3b8", fontSize: 11, maxWidth: 560, lineHeight: 1.45 }}>
              {subtitle}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
            {actions}
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}
