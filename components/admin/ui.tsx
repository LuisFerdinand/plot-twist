"use client";
import type { ComponentProps, ReactNode } from "react";
import { ACCENT_VAR, GAME_META } from "@/lib/games/meta";
import type { GameType } from "@/lib/engine/types";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------- helpers */

export function ago(ts: number | null, now = Date.now()) {
  if (!ts) return "never";
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export function bytes(n: number) {
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const fmt = (n: number) => new Intl.NumberFormat("en", { notation: n >= 10_000 ? "compact" : "standard" }).format(n);

export function gameName(type: string | null | undefined) {
  if (!type) return null;
  return GAME_META[type as GameType]?.shortName ?? type;
}

export function gameAccent(type: string | null | undefined) {
  const meta = type ? GAME_META[type as GameType] : undefined;
  return meta ? ACCENT_VAR[meta.accent] : "var(--pt-border)";
}

/* ------------------------------------------------------------- primitives */

/** Dashboard card: quieter than the game Panel (thin border, soft depth). */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("rounded-[1.25rem] border border-white/[0.07] bg-surface/80 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset,0_20px_40px_-28px_rgba(0,0,0,0.9)]", className)} {...props} />;
}

export function CardHeader({ title, subtitle, icon, actions, className }: { title: ReactNode; subtitle?: ReactNode; icon?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pt-5", className)}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-fg">
          {icon}
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Led({ on, warn, className }: { on: boolean; warn?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", on ? (warn ? "bg-reward" : "bg-action shadow-[0_0_10px_var(--pt-action)]") : "bg-line", className)}
    />
  );
}

const BADGE_TONE = {
  lime: "bg-action/15 text-action ring-action/30",
  violet: "bg-brand/15 text-brand ring-brand/30",
  pink: "bg-accent/15 text-accent ring-accent/30",
  cyan: "bg-info/15 text-info ring-info/30",
  yellow: "bg-reward/15 text-reward ring-reward/30",
  coral: "bg-danger/15 text-danger ring-danger/30",
  muted: "bg-white/5 text-muted ring-white/10",
} as const;
export type BadgeTone = keyof typeof BADGE_TONE;

/** Soft status pill (the dashboard counterpart of Chip). */
export function Badge({ tone = "muted", className, ...props }: ComponentProps<"span"> & { tone?: BadgeTone }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-0.5 text-xs font-semibold ring-1 ring-inset", BADGE_TONE[tone], className)} {...props} />;
}

export const STATUS_TONE: Record<string, BadgeTone> = { playing: "lime", lobby: "cyan", completed: "yellow", closed: "muted" };

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="inline-flex rounded-xl border border-white/[0.07] bg-bg/60 p-0.5" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn("min-h-8 rounded-[0.6rem] px-3 text-xs font-semibold transition-colors", value === o.id ? "bg-elevated text-fg shadow-sm" : "text-muted hover:text-fg")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      {icon && <div className="grid size-12 place-items-center rounded-2xl bg-white/5 text-muted">{icon}</div>}
      <p className="font-display font-bold">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn("block animate-pulse rounded-lg bg-white/[0.06]", className)} />;
}
