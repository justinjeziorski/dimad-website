"use client";

import React, { useEffect, useState } from "react";
import { AnimatedPoints } from "@/components/welcome/AnimatedPoints";
import { readCurrentPoints } from "@/lib/welcome/pointsSnapshot";

/**
 * Animated $DIM balance for the glass header momentum pill.
 * Listens for `dimad:points-changed` so mint/clock-in updates roll live.
 */
export function HeaderPointsPill() {
  const [value, setValue] = useState(() => readCurrentPoints());
  const [from, setFrom] = useState(() => readCurrentPoints());
  const [token, setToken] = useState(0);

  useEffect(() => {
    const sync = () => {
      const next = readCurrentPoints();
      setFrom((prev) => {
        // Keep previous on-screen value as the roll start.
        return prev;
      });
      setValue((prev) => {
        setFrom(prev);
        return next;
      });
      setToken((n) => n + 1);
    };
    const onPoints = () => sync();
    window.addEventListener("dimad:points-changed", onPoints);
    window.addEventListener("storage", onPoints);
    return () => {
      window.removeEventListener("dimad:points-changed", onPoints);
      window.removeEventListener("storage", onPoints);
    };
  }, []);

  return (
    <AnimatedPoints
      key={token}
      value={value}
      from={from}
      delayMs={80}
      durationMs={650}
      suffix=" $DIM"
      compact
    />
  );
}

export default HeaderPointsPill;
