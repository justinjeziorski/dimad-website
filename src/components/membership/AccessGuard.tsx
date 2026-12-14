"use client";

import { useEffect, type ReactNode } from "react";
import { useUser } from "@/components/auth/UserProvider";
import TrialBanner from "@/components/membership/TrialBanner";
import type { UserProfile } from "@/types/user";

function shell(children: ReactNode) {
  return (
    <main
      style={{
        minHeight: "100vh",
        margin: 0,
        padding: "72px 20px",
        background: "linear-gradient(180deg, #060911 0%, #0b0e14 55%, #060911 100%)",
        color: "#f8fafc",
        fontFamily: "ui-sans-serif, system-ui, sans-serif"
      }}
    >
      <div style={{ maxWidth: 480, margin: "0 auto" }}>{children}</div>
    </main>
  );
}

function ExpiredWall({ profile }: { profile: UserProfile }) {
  const pastDue = profile.subscriptionStatus === "past_due";
  const title = pastDue ? "Payment past due" : "Your membership is paused";
  const body = pastDue
    ? "Update billing to open the workspace again."
    : profile.subscriptionStatus === "trialing"
      ? "Your 7-day Premium trial has ended. Choose a plan to keep your workspace."
      : "Choose Launch, Premium, or Sovereign to keep your workspace.";

  return shell(
    <>
      <p style={{ margin: 0, color: "#fbbf24", fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase", fontWeight: 700 }}>
        dimad
      </p>
      <h1 style={{ fontSize: 28, margin: "10px 0 8px" }}>{title}</h1>
      <p style={{ color: "#94a3b8", lineHeight: 1.5 }}>{body}</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 20 }}>
        <a href="/checkout?plan=launch" style={linkStyle}>
          Launch · $9/mo
        </a>
        <a href="/checkout?plan=premium" style={linkStyle}>
          Premium · $39/mo
        </a>
        <a href="/checkout?plan=sovereign" style={linkStyle}>
          Sovereign · $199/mo
        </a>
      </div>
    </>
  );
}

const linkStyle = {
  display: "block",
  textAlign: "center" as const,
  background: "#f59e0b",
  color: "#0f172a",
  fontWeight: 700,
  textDecoration: "none",
  borderRadius: 999,
  padding: "12px 16px"
};

export default function AccessGuard({ children, requireProfile = true }: { children: ReactNode; requireProfile?: boolean }) {
  const { loading, firebaseUser, userProfile, hasActiveAccess, isAdmin } = useUser();

  useEffect(() => {
    if (!requireProfile || loading || !firebaseUser || userProfile || isAdmin) return;
    window.location.replace("/signup");
  }, [requireProfile, loading, firebaseUser, userProfile, isAdmin]);

  if (loading || (requireProfile && firebaseUser && !userProfile && !isAdmin)) {
    return shell(<p style={{ color: "#94a3b8" }}>Opening your workspace…</p>);
  }

  if (userProfile && !hasActiveAccess) return <ExpiredWall profile={userProfile} />;

  return (
    <>
      <TrialBanner />
      {children}
    </>
  );
}
