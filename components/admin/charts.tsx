"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Admin charts: hand-rolled SVG (no chart dependency). Series colours were
 * validated against the dark surface (lightness band, CVD and contrast):
 * brand violet #9C70FF and deep cyan #2FA8BA.
 */
export const SERIES = { violet: "#9c70ff", cyan: "#2fa8ba" } as const;

export interface Point {
  t: number;
  v: number;
}

/* ------------------------------------------------------------ geometry */

/** Monotone cubic (Fritsch-Carlson) path: smooth without overshooting the data. */
function monotonePath(pts: [number, number][]): string {
  const n = pts.length;
  if (n === 0) return "";
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`;
  const dx: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1));
  }
  const t: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0;
      t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i];
    const b = t[i + 1] / m[i];
    const s = a * a + b * b;
    if (s > 9) {
      const k = 3 / Math.sqrt(s);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${pts[i][0] + h},${pts[i][1] + t[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - t[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * pow;
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/* ----------------------------------------------------------- sparkline */

/** Decorative trend line for a stat tile. The tile's number and label carry the meaning. */
export function Sparkline({ points, color = SERIES.violet, className }: { points: Point[]; color?: string; className?: string }) {
  const id = useId();
  const W = 120;
  const H = 40;
  const max = Math.max(1, ...points.map((p) => p.v));
  const pts: [number, number][] = points.map((p, i) => [(i / Math.max(1, points.length - 1)) * W, H - 3 - (p.v / max) * (H - 8)]);
  const line = monotonePath(pts);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn("h-10 w-28", className)} aria-hidden preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {pts.length > 1 && (
        <>
          <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${id})`} />
          <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </>
      )}
    </svg>
  );
}

/* -------------------------------------------------------- activity chart */

export interface Series {
  id: string;
  label: string;
  color: string;
  points: Point[];
}

/**
 * Multi-series line chart with soft area fills, one y-axis, recessive grid,
 * a crosshair + tooltip on hover/focus, a legend, and a table view for
 * screen readers.
 */
export function ActivityChart({ series, formatX, formatTip, height = 260, label }: { series: Series[]; formatX: (t: number) => string; formatTip: (t: number) => string; height?: number; label: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const gid = useId();
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const n = series[0]?.points.length ?? 0;
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.v))));
  const iw = Math.max(0, width - pad.l - pad.r);
  const ih = height - pad.t - pad.b;
  const x = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f * 100) / 100);
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 64))));

  const paths = useMemo(
    () =>
      series.map((s) => {
        const pts = s.points.map((p, i) => [x(i), y(p.v)] as [number, number]);
        const line = monotonePath(pts);
        return { id: s.id, line, area: pts.length ? `${line}L${x(n - 1)},${pad.t + ih}L${x(0)},${pad.t + ih}Z` : "" };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, width, height, max],
  );

  function onMove(clientX: number) {
    const el = ref.current;
    if (!el || n === 0) return;
    const rx = clientX - el.getBoundingClientRect().left - pad.l;
    setHover(Math.min(n - 1, Math.max(0, Math.round((rx / Math.max(1, iw)) * (n - 1)))));
  }

  const tipLeft = hover === null ? 0 : x(hover);
  const flip = tipLeft > width - 180;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4" aria-hidden>
        {series.map((s) => (
          <span key={s.id} className="inline-flex items-center gap-2 text-xs font-medium text-muted">
            <span className="h-2 w-4 rounded-full" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <div
        ref={ref}
        className="relative select-none outline-none"
        style={{ height }}
        tabIndex={0}
        role="img"
        aria-label={label}
        onMouseMove={(e) => onMove(e.clientX)}
        onMouseLeave={() => setHover(null)}
        onTouchStart={(e) => onMove(e.touches[0].clientX)}
        onTouchMove={(e) => onMove(e.touches[0].clientX)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setHover((h) => Math.min(n - 1, (h ?? -1) + 1));
          else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? n) - 1));
          else if (e.key === "Escape") setHover(null);
        }}
        onBlur={() => setHover(null)}
      >
        {width > 0 && (
          <svg width={width} height={height} className="block overflow-visible" aria-hidden>
            <defs>
              {series.map((s) => (
                <linearGradient key={s.id} id={`${gid}-${s.id}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor={s.color} stopOpacity="0.28" />
                  <stop offset="1" stopColor={s.color} stopOpacity="0" />
                </linearGradient>
              ))}
            </defs>
            {ticks.map((tk) => (
              <g key={tk}>
                <line x1={pad.l} x2={width - pad.r} y1={y(tk)} y2={y(tk)} stroke="rgba(255,255,255,0.06)" strokeDasharray={tk === 0 ? undefined : "3 5"} />
                <text x={pad.l - 8} y={y(tk)} dy="0.32em" textAnchor="end" className="fill-[var(--pt-text-2)] font-mono text-[10px]">
                  {tk}
                </text>
              </g>
            ))}
            {series[0]?.points.map((p, i) =>
              i % labelEvery === 0 || i === n - 1 ? (
                <text key={p.t} x={x(i)} y={height - 6} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} className="fill-[var(--pt-text-2)] text-[10px]">
                  {formatX(p.t)}
                </text>
              ) : null,
            )}
            {paths.map((p) => (
              <path key={`a-${p.id}`} d={p.area} fill={`url(#${gid}-${p.id})`} />
            ))}
            {paths.map((p, i) => (
              <path key={`l-${p.id}`} d={p.line} fill="none" stroke={series[i].color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            ))}
            {hover !== null && (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="rgba(255,255,255,0.25)" />
                {series.map((s) => (
                  <circle key={s.id} cx={x(hover)} cy={y(s.points[hover]?.v ?? 0)} r="5" fill={s.color} stroke="var(--pt-surface)" strokeWidth="2" />
                ))}
              </g>
            )}
          </svg>
        )}
        {hover !== null && series[0]?.points[hover] && (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-36 rounded-xl border border-white/10 bg-elevated/95 px-3 py-2 text-xs shadow-xl backdrop-blur"
            style={flip ? { right: width - tipLeft + 12 } : { left: tipLeft + 12 }}
          >
            <p className="mb-1 font-semibold text-fg">{formatTip(series[0].points[hover].t)}</p>
            {series.map((s) => (
              <p key={s.id} className="flex items-center justify-between gap-4 text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="font-mono font-bold text-fg tabular-nums">{s.points[hover]?.v ?? 0}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            {series.map((s) => (
              <th key={s.id} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {series[0]?.points.map((p, i) => (
            <tr key={p.t}>
              <th scope="row">{formatTip(p.t)}</th>
              {series.map((s) => (
                <td key={s.id}>{s.points[i]?.v ?? 0}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* --------------------------------------------------------------- bar list */

/** Horizontal labelled bars (identity by label; colour is the entity's own accent). */
export function BarList({ rows }: { rows: { id: string; label: string; value: number; color: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.id} className="group" title={`${r.label}: ${r.value}`}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
            <span className="truncate font-medium text-fg">{r.label}</span>
            <span className="font-mono text-xs font-bold text-muted tabular-nums">{r.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: r.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
