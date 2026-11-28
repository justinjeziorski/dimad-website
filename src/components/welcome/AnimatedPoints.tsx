"use client";

import React, { useEffect, useMemo, useState } from "react";

type AnimatedPointsProps = {
  value: number;
  /** When set, counter starts here and rolls to `value` after delayMs. */
  from?: number;
  delayMs?: number;
  durationMs?: number;
  className?: string;
  suffix?: string;
  compact?: boolean;
};

const DIGITS = "0123456789";

/**
 * Per-digit odometer roller for the briefing / header.
 * Holds `from` until `delayMs`, then each digit column eases to `value`.
 */
export function AnimatedPoints({
  value,
  from,
  delayMs = 700,
  durationMs = 1800,
  className = "",
  suffix = "",
  compact = false
}: AnimatedPointsProps) {
  const start = from != null && Number.isFinite(from) ? Math.round(from) : Math.round(value);
  const end = Math.round(value);
  const [display, setDisplay] = useState(start);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setArmed(false);
    setDisplay(start);
    if (start === end) return;

    const t = window.setTimeout(() => {
      setArmed(true);
      setDisplay(end);
    }, delayMs);
    return () => window.clearTimeout(t);
  }, [start, end, delayMs]);

  // Pad to a shared width so columns don't jump when crossing powers of 10.
  const width = Math.max(
    String(Math.abs(start)).length,
    String(Math.abs(end)).length
  );
  const raw = String(Math.abs(display)).padStart(width, "0");
  const withGroup = useMemo(() => {
    // Insert grouping commas into the padded digit string from the right.
    const chars: string[] = [];
    let digitsSeen = 0;
    for (let i = raw.length - 1; i >= 0; i -= 1) {
      chars.push(raw[i]);
      digitsSeen += 1;
      if (digitsSeen % 3 === 0 && i !== 0) chars.push(",");
    }
    return chars.reverse();
  }, [raw]);

  return (
    <span
      className={className}
      style={{
        fontVariantNumeric: "tabular-nums",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        fontWeight: compact ? 700 : 800,
        display: "inline-flex",
        alignItems: "baseline",
        gap: "0.2em",
        whiteSpace: "nowrap",
        lineHeight: 1
      }}
      aria-label={`${end.toLocaleString("en-US")}${suffix}`}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "baseline",
          height: "1.2em",
          overflow: "hidden"
        }}
      >
        {withGroup.map((ch, i) =>
          /\d/.test(ch) ? (
            <DigitColumn
              key={`col-${i}`}
              digit={Number(ch)}
              armed={armed}
              durationMs={durationMs}
            />
          ) : (
            <span
              key={`sep-${i}`}
              style={{ display: "inline-block", width: "0.34em", textAlign: "center" }}
            >
              {ch}
            </span>
          )
        )}
      </span>
      {suffix ? <span>{suffix}</span> : null}
    </span>
  );
}

function DigitColumn({
  digit,
  armed,
  durationMs
}: {
  digit: number;
  armed: boolean;
  durationMs: number;
}) {
  return (
    <span
      style={{
        display: "inline-block",
        height: "1.2em",
        overflow: "hidden",
        width: "0.62em",
        textAlign: "center",
        position: "relative"
      }}
    >
      <span
        style={{
          display: "block",
          transform: `translateY(${-digit * 1.2}em)`,
          transition: armed
            ? `transform ${durationMs}ms cubic-bezier(0.12, 0.7, 0.16, 1)`
            : "none",
          willChange: "transform"
        }}
      >
        {DIGITS.split("").map((d) => (
          <span
            key={d}
            style={{
              display: "block",
              height: "1.2em",
              lineHeight: "1.2em"
            }}
          >
            {d}
          </span>
        ))}
      </span>
    </span>
  );
}

type FloatingDeltaProps = {
  delta: number;
  label?: string;
  /** Replay token — change to re-trigger the zoom pulse. */
  pulseKey?: number | string;
};

export function FloatingDeltaPill({
  delta,
  label = "since last login",
  pulseKey = 0
}: FloatingDeltaProps) {
  if (delta <= 0) return null;
  return (
    <span
      key={pulseKey}
      className="dw-delta-zoom"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "0.28rem 0.65rem",
        borderRadius: 999,
        border: "1px solid rgba(245, 185, 66, 0.65)",
        background:
          "linear-gradient(135deg, rgba(245,185,66,0.22), rgba(52,211,153,0.14))",
        color: "#f5b942",
        fontSize: 11,
        fontWeight: 700,
        fontVariantNumeric: "tabular-nums",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        boxShadow: "0 0 0 1px rgba(245,185,66,0.35), 0 0 22px rgba(245,185,66,0.35)",
        whiteSpace: "nowrap",
        transformOrigin: "right center"
      }}
    >
      +{delta.toLocaleString()} pts
      {label ? (
        <span style={{ color: "#94a3b8", fontWeight: 600, fontSize: 10 }}>{label}</span>
      ) : null}
    </span>
  );
}

type ToastProps = {
  text: string;
  id: number;
};

export function PointsToastStack({ toasts }: { toasts: ToastProps[] }) {
  if (!toasts.length) return null;
  return (
    <div
      aria-live="polite"
      style={{
        position: "absolute",
        top: 8,
        right: 12,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 6,
        pointerEvents: "none",
        zIndex: 5
      }}
    >
      {toasts.map((t) => (
        <span
          key={t.id}
          style={{
            fontVariantNumeric: "tabular-nums",
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            fontSize: 12,
            fontWeight: 800,
            color: "#34d399",
            textShadow: "0 0 12px rgba(52,211,153,0.45)",
            animation: "dw-toast-up 1.1s ease-out both"
          }}
        >
          {t.text}
        </span>
      ))}
    </div>
  );
}

export default AnimatedPoints;
