"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  airportLabel,
  flexibleAirportLabel,
  isFlexibleAirport,
  loadAirportDataset,
  searchAirports,
  type Airport,
  type AirportChoice
} from "@/lib/travel/airports";

type AirportAutocompleteProps = {
  label?: string;
  placeholder?: string;
  value?: AirportChoice | null;
  onChange: (value: AirportChoice | null) => void;
  id?: string;
  name?: string;
};

function choiceText(value: AirportChoice | null | undefined) {
  if (!value) return "";
  return isFlexibleAirport(value) ? value.label : airportLabel(value);
}

export default function AirportAutocomplete({
  label = "Airport",
  placeholder = "Search city or airport",
  value = null,
  onChange,
  id,
  name
}: AirportAutocompleteProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const rootRef = useRef<HTMLDivElement>(null);
  const [airports, setAirports] = useState<Airport[]>([]);
  const [query, setQuery] = useState(() => choiceText(value));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadAirportDataset()
      .then((rows) => {
        if (cancelled) return;
        setAirports(rows);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setQuery(choiceText(value));
  }, [value]);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const trimmed = query.trim();
  const matches = open ? searchAirports(airports, trimmed) : [];
  const showFlexible = open && trimmed.length >= 2;
  const optionCount = matches.length + (showFlexible ? 1 : 0);

  function chooseAirport(airport: Airport) {
    onChange(airport);
    setQuery(airportLabel(airport));
    setOpen(false);
  }

  function chooseFlexible() {
    const next = { flexible: true as const, query: trimmed, label: flexibleAirportLabel(trimmed) };
    onChange(next);
    setQuery(next.label);
    setOpen(false);
  }

  function chooseActive() {
    if (active < matches.length) {
      const airport = matches[active];
      if (airport) chooseAirport(airport);
      return;
    }
    if (showFlexible) chooseFlexible();
  }

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <label htmlFor={inputId} style={labelStyle}>
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={query}
        placeholder={placeholder}
        style={inputStyle}
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          setActive(0);
          setOpen(true);
          if (choiceText(value) !== next) onChange(null);
        }}
        onFocus={() => {
          if (query.trim().length >= 2) setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => (optionCount ? (index + 1) % optionCount : 0));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => (optionCount ? (index - 1 + optionCount) % optionCount : 0));
          } else if (event.key === "Enter" && open && optionCount) {
            event.preventDefault();
            chooseActive();
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && trimmed.length >= 2 ? (
        <div role="listbox" style={listStyle}>
          {matches.map((airport, index) => (
            <button
              key={airport.iata}
              type="button"
              role="option"
              aria-selected={index === active}
              style={index === active ? activeItemStyle : itemStyle}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(event) => {
                event.preventDefault();
                chooseAirport(airport);
              }}
            >
              <span style={codeStyle}>{airport.iata}</span> {airport.city}
              <span style={metaStyle}>
                {airport.name} · {airport.country}
              </span>
            </button>
          ))}
          {showFlexible ? (
            <button
              type="button"
              role="option"
              aria-selected={active === matches.length}
              style={active === matches.length ? activeItemStyle : itemStyle}
              onMouseEnter={() => setActive(matches.length)}
              onMouseDown={(event) => {
                event.preventDefault();
                chooseFlexible();
              }}
            >
              {flexibleAirportLabel(trimmed)}
            </button>
          ) : null}
          {!ready ? <div style={emptyStyle}>Loading airports…</div> : null}
          {ready && !matches.length ? <div style={emptyStyle}>No airports match. You can still leave this flexible.</div> : null}
        </div>
      ) : null}
    </div>
  );
}

const labelStyle = {
  display: "block",
  marginBottom: 6,
  fontSize: 12,
  color: "var(--text-secondary)"
} as const;

const inputStyle = {
  width: "100%",
  background: "var(--bg-nested)",
  color: "var(--text-primary)",
  border: "1px solid var(--border-hairline)",
  borderRadius: 12,
  padding: "10px 12px",
  fontSize: 13,
  outline: "none"
} as const;

const listStyle = {
  position: "absolute",
  zIndex: 30,
  left: 0,
  right: 0,
  marginTop: 4,
  maxHeight: "12rem",
  overflow: "auto",
  background: "var(--bg-card)",
  border: "1px solid var(--border-hairline)",
  borderRadius: 12,
  boxShadow: "var(--shadow-elevated)"
} as const;

const itemStyle = {
  display: "block",
  width: "100%",
  textAlign: "left",
  padding: "8px 12px",
  border: 0,
  borderBottom: "1px solid var(--border-hairline)",
  background: "transparent",
  color: "var(--text-primary)",
  fontSize: 12,
  cursor: "pointer"
} as const;

const activeItemStyle = { ...itemStyle, background: "var(--accent-gold-soft)" } as const;

const codeStyle = {
  fontFamily: "JetBrains Mono, ui-monospace, monospace",
  fontWeight: 700,
  color: "var(--accent-gold)"
} as const;

const metaStyle = {
  display: "block",
  fontSize: 11,
  color: "var(--text-muted)"
} as const;

const emptyStyle = {
  padding: "8px 12px",
  fontSize: 11,
  color: "var(--text-muted)"
} as const;
