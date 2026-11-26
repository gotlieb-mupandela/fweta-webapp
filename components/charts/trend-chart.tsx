"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export type TrendPoint = { day: string; value: number };

type Mode = "daily" | "cumulative";

const HEIGHT = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 44 };

function niceMax(value: number) {
  if (value <= 0) return 4;
  const pow = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 4, 5, 10]) {
    if (step * pow >= value) return step * pow;
  }
  return 10 * pow;
}

function compact(n: number) {
  return new Intl.NumberFormat("en-NA", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function dayLabel(day: string) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-NA", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * One series over days, with a daily / running-total switch.
 * The crosshair snaps to the nearest day; arrow keys move it for keyboard users.
 */
export type TrendMetric = { key: string; label: string; unit: string; points: TrendPoint[] };

export function TrendChart({
  points: basePoints,
  unit: baseUnit,
  title,
  metrics,
  defaultMode = "cumulative",
  formatValue = (n: number) => new Intl.NumberFormat("en-NA").format(n),
}: {
  points: TrendPoint[];
  unit: string;
  title: string;
  /** When given, tabs switch the chart between these series. The first is shown by default. */
  metrics?: TrendMetric[];
  defaultMode?: Mode;
  formatValue?: (n: number) => string;
}) {
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [metricKey, setMetricKey] = useState(metrics?.[0]?.key ?? "");
  const metric = metrics?.find((m) => m.key === metricKey);
  const points = metric?.points ?? basePoints;
  const unit = metric?.unit ?? baseUnit;
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const series = useMemo(() => {
    if (mode === "daily") return points;
    let run = 0;
    return points.map((p) => ({ day: p.day, value: (run += p.value) }));
  }, [points, mode]);

  const total = points.reduce((s, p) => s + p.value, 0);
  const max = niceMax(series.reduce((m, p) => Math.max(m, p.value), 0));
  const innerW = width - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const step = series.length > 1 ? innerW / (series.length - 1) : 0;
  const x = (i: number) => PAD.left + (series.length > 1 ? i * step : innerW / 2);
  const y = (v: number) => PAD.top + innerH - (v / max) * innerH;

  const line = series.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const area = series.length
    ? `${line}L${x(series.length - 1).toFixed(1)},${PAD.top + innerH}L${x(0).toFixed(1)},${PAD.top + innerH}Z`
    : "";
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const xEvery = Math.max(1, Math.ceil(series.length / Math.max(2, Math.floor(innerW / 90))));

  function pick(clientX: number) {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || series.length === 0) return;
    const i = Math.round((clientX - rect.left - PAD.left) / (step || 1));
    setHover(Math.min(series.length - 1, Math.max(0, i)));
  }

  const active = hover !== null ? series[hover] : null;

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <p className="flex items-baseline gap-2">
          <span className="font-display text-3xl leading-none tracking-tight tabular-nums">{formatValue(total)}</span>
          <span className="text-sm text-muted">{unit}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label={`${title} view`} className="inline-flex rounded-full bg-surface-2 p-1">
          {(["daily", "cumulative"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                "h-7 rounded-full px-3 text-xs font-medium capitalize transition",
                mode === m ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground",
              )}
            >
              {m}
            </button>
          ))}
        </div>
        {metrics && metrics.length > 1 ? (
          <div role="radiogroup" aria-label={`${title} metric`} className="inline-flex rounded-full bg-surface-2 p-1">
            {metrics.map((m) => (
              <button
                key={m.key}
                type="button"
                role="radio"
                aria-checked={metricKey === m.key}
                onClick={() => setMetricKey(m.key)}
                className={cn(
                  "h-7 rounded-full px-3 text-xs font-medium transition",
                  metricKey === m.key ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground",
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        ) : null}
        </div>
      </div>

      <div
        ref={box}
        className="relative w-full touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-gold/40 rounded-lg"
        tabIndex={0}
        role="img"
        aria-label={`${title}, ${mode}. ${formatValue(total)} ${unit} in this range.`}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          setHover((h) => {
            const cur = h ?? series.length - 1;
            return Math.min(series.length - 1, Math.max(0, cur + (e.key === "ArrowLeft" ? -1 : 1)));
          });
        }}
      >
        <svg width={width} height={HEIGHT} className="block max-w-full" aria-hidden>
          {yTicks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--border)"
                strokeDasharray={t === 0 ? undefined : "2 4"}
              />
              <text x={PAD.left - 8} y={y(t) + 3.5} textAnchor="end" fontSize="10" fill="var(--muted)">
                {compact(t)}
              </text>
            </g>
          ))}
          {series.map((p, i) =>
            // Skip a regular tick that would crowd the pinned last-day label.
            (i % xEvery === 0 && series.length - 1 - i >= xEvery * 0.8) || i === series.length - 1 ? (
              <text
                key={p.day}
                x={x(i)}
                y={HEIGHT - 8}
                textAnchor={i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"}
                fontSize="10"
                fill="var(--muted)"
              >
                {dayLabel(p.day)}
              </text>
            ) : null,
          )}
          <path d={area} fill="var(--gold)" fillOpacity={0.14} />
          <path d={line} fill="none" stroke="var(--gold-deep)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {active && hover !== null ? (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--border-strong)" />
              <circle cx={x(hover)} cy={y(active.value)} r={4.5} fill="var(--gold-deep)" stroke="var(--surface)" strokeWidth={2} />
            </g>
          ) : null}
        </svg>

        {active && hover !== null ? (
          <div
            className="pointer-events-none absolute top-1 z-10 min-w-28 rounded-xl border border-border bg-surface px-3 py-2 shadow-[var(--shadow-lift)]"
            style={{
              left: Math.min(Math.max(x(hover) - 56, 0), width - 128),
            }}
          >
            <p className="text-sm font-semibold tabular-nums text-foreground">{formatValue(active.value)}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <span className="inline-block h-0.5 w-3 rounded-full bg-gold-deep" aria-hidden />
              {mode === "daily" ? unit : `${unit} to date`} · {dayLabel(active.day)}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
