"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { RANGE_PRESETS, SOURCE_LABELS, buildCashModel, defaultChartView } from "@/lib/finances/chartQuery";
import { money } from "@/lib/finances/ledgerEngine";
import { niceAxis } from "@/lib/finances/niceTicks";
import type { CashPoint, ChartViewState } from "@/lib/finances/types";
import type { LedgerSource, UnifiedTransaction } from "@/lib/revenue/types";

type Hover = { x: number; y: number; title: string; lines: string[] } | null;

const REVENUE = "#D4AF37";
const EXPENSES = "#E57373";
const NET = "#7DCEA0";

export default function FinancialChartWorkspace({ ledger }: { ledger: UnifiedTransaction[] }) {
  const discoveredSources = useMemo(() => {
    const found = new Set<LedgerSource>();
    for (const row of ledger) found.add(row.source);
    return [...found];
  }, [ledger]);
  const currencies = useMemo(() => {
    const found = new Set<string>(["USD"]);
    for (const row of ledger) found.add((row.currency || "USD").toUpperCase());
    return [...found].sort();
  }, [ledger]);

  const [view, setView] = useState<ChartViewState>(() => defaultChartView([]));
  const [seeded, setSeeded] = useState(false);
  const [rates, setRates] = useState<Record<string, number>>({ USD: 1 });
  const [ratesReady, setRatesReady] = useState(false);
  const [hover, setHover] = useState<Hover>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [inspect, setInspect] = useState<CashPoint | null>(null);

  useEffect(() => {
    if (seeded || !discoveredSources.length) return;
    setView((current) => (current.sources.length ? current : { ...current, sources: discoveredSources }));
    setSeeded(true);
  }, [discoveredSources, seeded]);

  useEffect(() => {
    const display = (view.currency || "USD").toUpperCase();
    let cancelled = false;
    setRatesReady(false);
    void fetch(`/api/fx?base=${encodeURIComponent(display)}`, { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`fx_${res.status}`);
        return (await res.json()) as { rates?: Record<string, number> };
      })
      .then((json) => {
        if (cancelled) return;
        setRates({ [display]: 1, ...(json.rates || {}) });
        setRatesReady(true);
      })
      .catch(() => {
        if (cancelled) return;
        setRates({ [display]: 1 });
        setRatesReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [view.currency]);

  const model = useMemo(
    () => buildCashModel(ledger, view, rates, ratesReady),
    [ledger, view, rates, ratesReady]
  );
  const patch = (partial: Partial<ChartViewState>) => setView((current) => ({ ...current, ...partial }));
  const format = (value: number) => money(value, view.currency || "USD");

  const toggleSource = (source: LedgerSource) => {
    const on = view.sources.includes(source);
    patch({ sources: on ? view.sources.filter((item) => item !== source) : [...view.sources, source] });
  };

  return (
    <section style={wrap}>
      <style>{`
        select.finance-native-select:focus {
          color: #000000 !important;
          background-color: #ffffff !important;
          color-scheme: light !important;
        }
        select.finance-native-select option,
        select.finance-native-select option:checked,
        select.finance-native-select option:hover {
          color: #000000 !important;
          background-color: #ffffff !important;
          color-scheme: light !important;
        }
      `}</style>

      <div style={toolbar}>
        <div style={row}>
          {RANGE_PRESETS.map((preset) => (
            <button key={preset} type="button" onClick={() => patch({ range: preset })} style={pill(view.range === preset)}>
              {preset}
            </button>
          ))}
          <span style={divider} />
          {(["daily", "weekly", "monthly"] as const).map((grouping) => (
            <button key={grouping} type="button" onClick={() => patch({ grouping })} style={pill(view.grouping === grouping)}>
              {grouping[0]!.toUpperCase() + grouping.slice(1)}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => patch({ showNet: !view.showNet })} style={legend(NET, view.showNet)}>
          <span style={{ ...dot, background: NET }} />
          Net
        </button>
      </div>

      <div style={{ ...row, marginBottom: 10 }}>
        <button
          type="button"
          onClick={() => patch({ sources: discoveredSources })}
          style={pill(discoveredSources.length > 0 && discoveredSources.every((source) => view.sources.includes(source)))}
        >
          All sources
        </button>
        {(discoveredSources.length ? discoveredSources : view.sources).map((source) => (
          <button key={source} type="button" onClick={() => toggleSource(source)} style={pill(view.sources.includes(source))}>
            {SOURCE_LABELS[source]}
          </button>
        ))}
        <select
          className="finance-native-select"
          aria-label="Expense category"
          value={view.category}
          onChange={(event) => patch({ category: event.target.value })}
          style={field}
        >
          <option value="all">All expenses</option>
          {model.categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
        <select
          className="finance-native-select"
          aria-label="Display currency"
          value={view.currency}
          onChange={(event) => patch({ currency: event.target.value })}
          style={field}
        >
          {currencies.map((currency) => (
            <option key={currency} value={currency}>
              {currency}
            </option>
          ))}
        </select>
      </div>

      <div style={cards}>
        <Summary label="Total Revenue" value={format(model.totals.revenue)} color={REVENUE} />
        <Summary label="Total Expenses" value={format(model.totals.expenses)} color={EXPENSES} />
        <Summary label="Net" value={format(model.totals.net)} color={model.totals.net >= 0 ? NET : "#f1f5f9"} />
      </div>
      {model.skipped.length ? (
        <div style={{ color: "#64748b", fontSize: 11, marginBottom: 8 }}>
          Waiting on Frankfurter rates for {model.skipped.join(", ")}.
        </div>
      ) : null}

      <div style={{ ...row, marginBottom: 6 }}>
        <Legend color={REVENUE} label="Revenue" />
        <Legend color={EXPENSES} label="Expenses" />
        {view.showNet ? <Legend color={NET} label="Net" /> : null}
      </div>

      <div style={{ position: "relative", minHeight: 280 }} onMouseLeave={() => { setHover(null); setHoverIndex(null); }}>
        <CashChart
          points={model.points}
          showNet={view.showNet}
          currency={view.currency || "USD"}
          hoverIndex={hoverIndex}
          onHover={(index, next) => {
            setHoverIndex(index);
            setHover(next);
          }}
          onInspect={(index) => {
            const point = model.points[index];
            if (point) setInspect(point);
          }}
        />
        {hover ? (
          <div style={{ ...tooltip, left: Math.min(hover.x + 12, 640), top: Math.max(8, hover.y - 8) }}>
            <div style={{ fontWeight: 800, marginBottom: 4 }}>{hover.title}</div>
            {hover.lines.map((line, index) => (
              <div key={`${index}-${line}`} style={{ color: "#94a3b8", fontSize: 11 }}>
                {line}
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {inspect ? (
        <div style={{ ...panel, marginTop: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <strong style={{ fontSize: 12 }}>{inspect.label}</strong>
            <button type="button" onClick={() => setInspect(null)} style={pill(false)}>
              Close
            </button>
          </div>
          <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
            {inspect.items.slice(0, 8).map((row) => (
              <div key={row.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12 }}>
                <span>
                  {row.merchantOrCustomer || row.platformLabel}
                  <span style={{ color: "#64748b" }}>
                    {" "}
                    · {row.date.slice(0, 10)} · {SOURCE_LABELS[row.source]}
                  </span>
                </span>
                <span>{money(row.amount, row.currency || view.currency)}</span>
              </div>
            ))}
            {!inspect.items.length ? <span style={{ color: "#64748b", fontSize: 12 }}>No activity in this period.</span> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function CashChart({
  points,
  showNet,
  currency,
  hoverIndex,
  onHover,
  onInspect
}: {
  points: CashPoint[];
  showNet: boolean;
  currency: string;
  hoverIndex: number | null;
  onHover: (index: number | null, hover: Hover) => void;
  onInspect: (index: number) => void;
}) {
  const W = 760;
  const H = 300;
  const pad = { t: 16, r: 16, b: 42, l: 58 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const values = points.flatMap((point) => {
    const upward = [Math.max(0, point.revenue), Math.max(0, point.expenses)];
    return showNet ? [...upward, point.net] : upward;
  });
  const axis = niceAxis(values.length ? values : [0]);
  const span = axis.max - axis.min || 1;
  const y = (value: number) => pad.t + ((axis.max - value) / span) * innerH;
  const n = Math.max(1, points.length);
  const slot = innerW / n;
  const barW = Math.min(16, Math.max(3, (slot - 10) / 3));
  const labelEvery = Math.max(1, Math.ceil(n / 8));
  const xAt = (index: number) => pad.l + slot * index + slot / 2;
  const baseline = y(0);

  const netPath = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${xAt(index)},${y(point.net)}`)
    .join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={300} style={{ display: "block" }}>
      {axis.ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={pad.l}
            x2={W - pad.r}
            y1={y(tick)}
            y2={y(tick)}
            stroke={tick === 0 ? "rgba(248,250,252,0.2)" : "rgba(255,255,255,0.06)"}
          />
          <text x={4} y={y(tick) + 3} fill="#64748b" fontSize={9}>
            {axisMoney(tick, currency)}
          </text>
        </g>
      ))}
      {points.map((point, index) => {
        const cx = xAt(index);
        const revenueH = point.revenue > 0 ? baseline - y(point.revenue) : 0;
        const expenseH = point.expenses > 0 ? baseline - y(point.expenses) : 0;
        return (
          <g key={point.key}>
            {revenueH > 0 ? (
              <rect x={cx - barW - 2} y={baseline - revenueH} width={barW} height={revenueH} rx={2} fill={REVENUE} />
            ) : null}
            {expenseH > 0 ? (
              <rect x={cx + 2} y={baseline - expenseH} width={barW} height={expenseH} rx={2} fill={EXPENSES} />
            ) : null}
            {index % labelEvery === 0 ? (
              <text x={cx} y={H - 12} textAnchor="middle" fill="#64748b" fontSize={9}>
                {point.label}
              </text>
            ) : null}
            <rect
              x={pad.l + slot * index}
              y={pad.t}
              width={slot}
              height={innerH}
              fill="transparent"
              onMouseMove={(event) => {
                const svg = event.currentTarget.ownerSVGElement;
                if (!svg) return;
                const rect = svg.getBoundingClientRect();
                onHover(index, {
                  title: point.label,
                  lines: [
                    `Revenue ${money(point.revenue, currency)}`,
                    `Expenses ${money(point.expenses, currency)}`,
                    `Net ${money(point.net, currency)}`
                  ],
                  x: event.clientX - rect.left,
                  y: event.clientY - rect.top
                });
              }}
              onClick={() => onInspect(index)}
            />
          </g>
        );
      })}
      {showNet && points.length > 1 ? (
        <path d={netPath} fill="none" stroke={NET} strokeWidth={2} pointerEvents="none" />
      ) : null}
      {showNet
        ? points.map((point, index) => (
            <circle key={`net-${point.key}`} cx={xAt(index)} cy={y(point.net)} r={2.5} fill={NET} pointerEvents="none" />
          ))
        : null}
      {hoverIndex != null ? (
        <line
          pointerEvents="none"
          x1={xAt(hoverIndex)}
          x2={xAt(hoverIndex)}
          y1={pad.t}
          y2={pad.t + innerH}
          stroke="rgba(248,250,252,0.28)"
        />
      ) : null}
    </svg>
  );
}

function axisMoney(value: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD",
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2
  }).format(value);
}

function Summary({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={card}>
      <div style={{ fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: "#64748b", fontWeight: 700 }}>{label}</div>
      <div style={{ marginTop: 6, fontSize: 18, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#94a3b8", fontSize: 11 }}>
      <span style={{ ...dot, background: color }} />
      {label}
    </span>
  );
}

const wrap: CSSProperties = {
  padding: "14px 16px 12px",
  borderRadius: 16,
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
  background: "linear-gradient(180deg, rgba(255,255,255,0.035) 0%, transparent 100%)"
};
const toolbar: CSSProperties = { display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 8 };
const row: CSSProperties = { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" };
const cards: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginBottom: 10 };
const card: CSSProperties = {
  padding: "10px 12px",
  borderRadius: 12,
  background: "rgba(255,255,255,0.02)",
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)"
};
const panel: CSSProperties = {
  marginBottom: 10,
  padding: 12,
  borderRadius: 12,
  background: "rgba(255,255,255,0.02)",
  boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)"
};
const field: CSSProperties = {
  background: "rgba(255,255,255,0.03)",
  color: "#f1f5f9",
  border: "none",
  borderRadius: 8,
  padding: "6px 8px",
  fontSize: 11,
  fontFamily: "inherit"
};
const dot: CSSProperties = { width: 8, height: 8, borderRadius: 99, display: "inline-block" };
const divider: CSSProperties = { width: 1, height: 16, background: "rgba(255,255,255,0.08)", margin: "0 2px" };
const tooltip: CSSProperties = {
  position: "absolute",
  zIndex: 5,
  pointerEvents: "none",
  minWidth: 160,
  maxWidth: 280,
  padding: "8px 10px",
  borderRadius: 12,
  background: "#121821",
  boxShadow: "0 8px 24px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.1)",
  fontSize: 12
};

function pill(active: boolean): CSSProperties {
  return {
    border: "none",
    background: active ? "rgba(245,158,11,0.15)" : "transparent",
    color: active ? "#fcd34d" : "#94a3b8",
    borderRadius: 999,
    padding: "6px 11px",
    fontSize: 10,
    fontWeight: 600,
    cursor: "pointer",
    boxShadow: active ? "inset 0 0 0 1px rgba(245,158,11,0.35)" : "inset 0 0 0 1px rgba(255,255,255,0.06)"
  };
}

function legend(color: string, on: boolean): CSSProperties {
  return {
    ...pill(on),
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    color: on ? "#e2e8f0" : "#64748b",
    boxShadow: `inset 0 0 0 1px ${on ? color : "rgba(255,255,255,0.06)"}`
  };
}
