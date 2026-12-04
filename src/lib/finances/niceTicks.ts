/** Heckbert-style "nice" steps: 1, 2, 2.5, 5, 10 × 10^n. */
const NICE_FRACTIONS = [1, 2, 2.5, 5, 10];

export function niceStep(rough: number): number {
  if (!Number.isFinite(rough) || rough <= 0) return 1;
  const exp = Math.floor(Math.log10(rough));
  const base = 10 ** exp;
  const frac = rough / base;
  const pick = NICE_FRACTIONS.find((n) => frac <= n + 1e-9) ?? 10;
  const step = pick * base;
  return Math.round(step * 1e6) / 1e6;
}

export type NiceAxis = {
  min: number;
  max: number;
  step: number;
  ticks: number[];
};

function roundTick(value: number, step: number) {
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  const factor = 10 ** Math.min(6, digits + 2);
  return Math.round(value * factor) / factor;
}

/**
 * Axis covering the data, pinned through zero, with headroom above the peak
 * so the top tick is a clean step rather than the raw maximum.
 */
export function niceAxis(values: number[], targetIntervals = 4): NiceAxis {
  const finite = values.filter((value) => Number.isFinite(value));
  const peak = Math.max(0, ...finite, 0);
  const floor = Math.min(0, ...finite, 0);
  if (peak === 0 && floor === 0) {
    return { min: 0, max: 100, step: 25, ticks: [0, 25, 50, 75, 100] };
  }
  const span = Math.max(peak - floor, peak, 1);
  const step = niceStep((span * 1.08) / Math.max(1, targetIntervals));
  let max = Math.ceil((peak * 1.08) / step) * step;
  if (max <= peak) max += step;
  let min = floor < 0 ? Math.floor((floor * 1.08) / step) * step : 0;
  if (min > floor) min -= step;
  const ticks: number[] = [];
  for (let value = min; value <= max + step * 0.001; value += step) {
    ticks.push(roundTick(value, step));
    if (ticks.length > 12) break;
  }
  return { min, max: ticks[ticks.length - 1] ?? max, step, ticks };
}

export function percentAxis(): NiceAxis {
  return { min: 0, max: 100, step: 25, ticks: [0, 25, 50, 75, 100] };
}
