"use client";

import React from "react";

/** Brand gold matched to theme `--accent-gold`. */
export const DIMAD_GOLD = "#f5b942";
/** Deep navy matched to `--bg-canvas`. */
export const DIMAD_NAVY = "#060911";

type DimadLogoProps = {
  className?: string;
  /** Icon + wordmark stacked (default) or icon-only. */
  variant?: "full" | "mark";
  /** Foreground color for mark + wordmark. */
  color?: string;
  /** Optional navy plate behind the stacked logo. */
  showPlate?: boolean;
  plateColor?: string;
  /** Accessible label; omit for decorative use. */
  title?: string;
};

/**
 * Vector recreation of the Dimad mark: rounded “D” with a four-point spark cutout,
 * plus geometric lowercase wordmark — colors locked to navy/gold theme tokens.
 */
export function DimadLogo({
  className = "",
  variant = "full",
  color = DIMAD_GOLD,
  showPlate = false,
  plateColor = DIMAD_NAVY,
  title = "dimad"
}: DimadLogoProps) {
  return (
    <div
      className={className}
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      style={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        gap: variant === "full" ? "0.5rem" : 0,
        ...(showPlate
          ? {
              background: plateColor,
              padding: "1.1rem 1.35rem 1rem",
              borderRadius: "1rem"
            }
          : null)
      }}
    >
      <svg
        viewBox="0 0 100 100"
        width="100%"
        height="auto"
        style={{ display: "block", width: "100%", maxWidth: variant === "full" ? 118 : 76 }}
        aria-hidden="true"
      >
        <path fill={color} fillRule="evenodd" d={MARK_PATH} />
      </svg>
      {variant === "full" ? (
        <div
          style={{
            fontFamily:
              'ui-rounded, "Avenir Next", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif',
            fontWeight: 800,
            fontSize: "clamp(1.65rem, 4.2vw, 2.05rem)",
            letterSpacing: "-0.045em",
            color,
            lineHeight: 1,
            textTransform: "lowercase",
            userSelect: "none"
          }}
        >
          dimad
        </div>
      ) : null}
    </div>
  );
}

/**
 * Outer heavy rounded D + four-point spark negative space.
 * Stem sits on the left; spark sits center-left in the bowl.
 */
const MARK_PATH = [
  // Outer D
  "M24 10",
  "H52",
  "C76 10 92 28 92 50",
  "C92 72 76 90 52 90",
  "H24",
  "C18.5 90 14 85.5 14 80",
  "V20",
  "C14 14.5 18.5 10 24 10",
  "Z",
  // Four-point spark cutout
  "M48 26",
  "L54.2 43.8",
  "L72 50",
  "L54.2 56.2",
  "L48 74",
  "L41.8 56.2",
  "L24 50",
  "L41.8 43.8",
  "Z"
].join(" ");

export default DimadLogo;
