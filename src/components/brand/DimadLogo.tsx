"use client";

import React from "react";
import {
  DIMAD_LOGO_ARMS,
  DIMAD_LOGO_GOLD,
  DIMAD_LOGO_NAME,
  DIMAD_LOGO_NAVY,
  DIMAD_LOGO_STROKE,
  DIMAD_LOGO_VIEWBOX,
  DIMAD_WORDMARK_PATH
} from "@/components/brand/dimadLogoMark";

/** Brand gold for the Dimad wordmark. */
export const DIMAD_GOLD = DIMAD_LOGO_GOLD;
/** Deep navy matched to `--bg-canvas`. */
export const DIMAD_NAVY = DIMAD_LOGO_NAVY;

type DimadLogoProps = {
  className?: string;
  /** Foreground color for the wordmark and crosshair. */
  color?: string;
  /** Accessible name. Matches the Firestore brand record. */
  title?: string;
};

const ARMS = [
  DIMAD_LOGO_ARMS.top,
  DIMAD_LOGO_ARMS.bottom,
  DIMAD_LOGO_ARMS.left,
  DIMAD_LOGO_ARMS.right
];

/**
 * Vector Dimad logo: gold “dimad” wordmark with a registration crosshair.
 * Drawn in code so the welcome screen does not depend on an image file.
 */
export function DimadLogo({
  className = "",
  color = DIMAD_GOLD,
  title = DIMAD_LOGO_NAME
}: DimadLogoProps) {
  return (
    <svg
      className={className}
      viewBox={DIMAD_LOGO_VIEWBOX}
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      style={{ display: "block", width: "100%", height: "auto" }}
    >
      {ARMS.map((pts, index) => (
        <line
          key={index}
          x1={pts[0]}
          y1={pts[1]}
          x2={pts[2]}
          y2={pts[3]}
          stroke={color}
          strokeWidth={DIMAD_LOGO_STROKE}
          strokeLinecap="butt"
        />
      ))}
      <path fill={color} d={DIMAD_WORDMARK_PATH} />
    </svg>
  );
}

export default DimadLogo;
