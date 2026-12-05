"use client";
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleCheck, Database, Flag, FlaskConical, Gamepad2, MessageSquarePlus, Radio, TriangleAlert, UserPlus, Users, Zap } from "lucide-react";
import { api } from "@/lib/client/api";
import { GAME_META } from "@/lib/games/meta";
import type { GameType } from "@/lib/engine/types";
import { cn } from "@/lib/utils";
import { useAdmin } from "./admin-context";
import { ActivityChart, BarList, SERIES, Sparkline, type Point } from "./charts";
import { RoomsTable } from "./rooms";
import { Badge, bytes, Card, CardHeader, EmptyState, fmt, gameAccent, Segmented, Skeleton } from "./ui";

interface Metrics {
  at: number;
  eventsByHour: Point[];
  partiesStartedByDay: Point[];
  partiesCompletedByDay: Point[];
  signupsByDay: Point[];
  gamesPlayed30d: { game: string; n: number }[];
}

function useMetrics() {
  const [m, setM] = useState<Metrics | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api<Metrics>("/api/admin/metrics")
        .then((r) => alive && setM(r))
        .catch(() => undefined);
    void load();
    const t = setInterval(() => document.visibilityState === "visible" && void load(), 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return m;
}

const sum = (pts: Point[]) => pts.reduce((a, p) => a + p.v, 0);

/** Change of the last `n` buckets vs the `n` before, as a percentage (null when there's no baseline). */
function delta(pts: Point[], n: number): number | null {
  const cur = sum(pts.slice(-n));
  const prev = sum(pts.slice(-2 * n, -n));
  if (prev === 0) return cur === 0 ? 0 : null;
  return Math.round(((cur - prev) / prev) * 100);
}

function greeting(h: number) {
  if (h < 5) return "Burning the midnight oil";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function OverviewPage() {
  const { admin, overview: o, base, liveRooms, updatedAt } = useAdmin();
  const m = useMetrics();
  const [range, setRange] = useState<"14d" | "24h">("14d");
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => {
    // Client clock only (avoids a server/client mismatch in the greeting).
    const t = setTimeout(() => setHour(new Date().getHours()), 0);
    return () => clearTimeout(t);
  }, []);
  const first = admin.name.split(" ")[0];

  const tiles = [
    {
      label: "Players online",
      value: o ? fmt(o.onlinePlayers) : null,
      sub: o ? `+${o.onlineBots} bots connected` : "",
      icon: Users,
      tone: "text-action bg-action/10",
      spark: null as Point[] | null,
      change: null as number | null,
      changeLabel: "",
    },
    {
      label: "Events / hour",
      value: o ? fmt(o.eventsLastHour) : null,
      sub: o ? `${fmt(o.eventsLastDay)} in 24h` : "",
      icon: Zap,
      tone: "text-info bg-info/10",
      spark: m?.eventsByHour ?? null,
      change: m ? delta(m.eventsByHour, 1) : null,
      changeLabel: "vs prev. hour",
      color: SERIES.cyan,
    },
    {
      label: "Parties this week",
      value: m ? fmt(sum(m.partiesStartedByDay.slice(-7))) : null,
      sub: o ? `${o.rooms.playing} playing · ${o.rooms.lobby} in lobby` : "",
      icon: Gamepad2,
      tone: "text-brand bg-brand/10",
      spark: m?.partiesStartedByDay ?? null,
      change: m ? delta(m.partiesStartedByDay, 7) : null,
      changeLabel: "vs last week",
      color: SERIES.violet,
    },
    {
      label: "Registered users",
      value: o ? fmt(o.users) : null,
      sub: o ? `+${o.newUsers7d} this week` : "",
      icon: UserPlus,
      tone: "text-accent bg-accent/10",
      spark: m?.signupsByDay ?? null,
      change: m ? delta(m.signupsByDay, 7) : null,
      changeLabel: "vs last week",
      color: SERIES.violet,
    },
  ];

  const fmtDay = (t: number) => new Date(t).toLocaleDateString("en", { day: "numeric", month: "short" });
  const fmtHour = (t: number) => new Date(t).toLocaleTimeString("en", { hour: "numeric" });
  const fmtHourLong = (t: number) => new Date(t).toLocaleString("en", { weekday: "short", hour: "numeric", minute: "2-digit" });

  return (
    <div className="space-y-4">
      {/* Hero */}
      <Card className="relative overflow-hidden border-brand/20 bg-gradient-to-br from-brand/30 via-surface to-accent/10">
        <div aria-hidden className="pt-halftone pointer-events-none absolute inset-0 opacity-[0.15]" />
        <div className="relative grid items-center gap-4 p-6 sm:p-8 md:grid-cols-[1fr_auto]">
          <div className="max-w-xl">
            <p className="text-sm font-medium text-muted">
              {hour === null ? "Hello" : greeting(hour)}, {first} <span aria-hidden>👋</span>
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              The party never stops. <span className="text-action">Here&apos;s tonight.</span>
            </h1>
            <p className="mt-2 text-sm text-muted">
              {o ? (
                <>
                  <span className="font-semibold text-fg">{o.rooms.playing}</span> {o.rooms.playing === 1 ? "party is" : "parties are"} playing right now with{" "}
                  <span className="font-semibold text-fg">{o.onlinePlayers}</span> {o.onlinePlayers === 1 ? "player" : "players"} online
                  {o.openReports > 0 && (
                    <>
                      , and <span className="font-semibold text-danger">{o.openReports}</span> {o.openReports === 1 ? "report needs" : "reports need"} a look
                    </>
                  )}
                  .
                </>
              ) : (
                "Syncing live stats…"
              )}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link
                href={`${base}/playtest`}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border-2 border-black bg-action px-4 text-sm font-bold text-ink shadow-hard-sm transition-transform hover:-translate-y-0.5"
              >
                <FlaskConical className="size-4" /> Playtest a game
              </Link>
              <Link
                href={`${base}/questions`}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-fg backdrop-blur transition-colors hover:bg-white/10"
              >
                <MessageSquarePlus className="size-4" /> Add a question
              </Link>
            </div>
          </div>
          <Image src="/assets/brand/characters-hero.webp" alt="" width={360} height={220} className="hidden h-44 w-auto object-contain drop-shadow-[0_20px_30px_rgba(0,0,0,0.6)] md:block" priority />
        </div>
      </Card>

      {/* KPI tiles */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="flex items-start gap-4 p-5">
            <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", t.tone)}>
              <t.icon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted">{t.label}</p>
              {t.value === null ? <Skeleton className="mt-1.5 h-8 w-16" /> : <p className="mt-0.5 font-display text-3xl font-bold tabular-nums">{t.value}</p>}
              {t.change !== null ? (
                <p className={cn("mt-1 inline-flex items-center gap-0.5 text-xs font-semibold", t.change >= 0 ? "text-action" : "text-danger")}>
                  {t.change >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                  {Math.abs(t.change)}% <span className="ml-1 font-normal text-muted">{t.changeLabel}</span>
                </p>
              ) : (
                <p className="mt-1 truncate text-xs text-muted">{t.sub}</p>
              )}
            </div>
            {t.spark && <Sparkline points={t.spark} color={t.color} className="mt-4 hidden shrink-0 sm:block" />}
          </Card>
        ))}
      </div>

      {/* Activity + attention */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="pb-5">
          <CardHeader
            title="Party activity"
            subtitle={range === "14d" ? "Parties started vs. completed per day" : "Realtime events per hour"}
            actions={
              <Segmented
                label="Time range"
                value={range}
                onChange={setRange}
                options={[
                  { id: "14d", label: "14 days" },
                  { id: "24h", label: "24 hours" },
                ]}
              />
            }
          />
          <div className="px-5 pt-4">
            {!m ? (
              <Skeleton className="h-[290px]" />
            ) : range === "14d" ? (
              <ActivityChart
                label="Parties started and completed per day over the last 14 days"
                formatX={fmtDay}
                formatTip={(t) => new Date(t).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" })}
                series={[
                  { id: "started", label: "Started", color: SERIES.violet, points: m.partiesStartedByDay },
                  { id: "completed", label: "Completed", color: SERIES.cyan, points: m.partiesCompletedByDay },
                ]}
              />
            ) : (
              <ActivityChart
                label="Realtime events per hour over the last 24 hours"
                formatX={fmtHour}
                formatTip={fmtHourLong}
                series={[{ id: "events", label: "Events", color: SERIES.cyan, points: m.eventsByHour }]}
              />
            )}
          </div>
        </Card>

        <Attention />
      </div>

      {/* Live parties + games */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader
            icon={<Radio className="size-4 text-action" />}
            title="Live parties"
            subtitle="Click a party to inspect it."
            actions={
              <Link href={`${base}/parties`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
                View all <ArrowRight className="size-4" />
              </Link>
            }
          />
          <div className="mt-3">
            <RoomsTable
              rooms={liveRooms}
              loaded={updatedAt !== null}
              limit={6}
              empty={
                <EmptyState icon={<Radio className="size-5" />} title="It's quiet in here">
                  No lobbies or games right now.{" "}
                  <Link href={`${base}/playtest`} className="font-semibold text-action underline-offset-4 hover:underline">
                    Start a playtest
                  </Link>
                  .
                </EmptyState>
              }
            />
          </div>
        </Card>

        <Card className="pb-5">
          <CardHeader title="Games played" subtitle="Last 30 days" />
          <div className="px-5 pt-4">
            {!m ? (
              <div className="space-y-4">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-8" />
                ))}
              </div>
            ) : m.gamesPlayed30d.length === 0 ? (
              <EmptyState icon={<Gamepad2 className="size-5" />} title="No games yet" />
            ) : (
              <BarList rows={m.gamesPlayed30d.map((g) => ({ id: g.game, label: GAME_META[g.game as GameType]?.name ?? g.game, value: g.n, color: gameAccent(g.game) }))} />
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- attention */

interface ReportRow {
  id: string;
  targetType: string;
  reason: string;
  status: string;
  createdAt: number;
  roomCode: string | null;
}
interface Check {
  id: string;
  label: string;
  status: "ok" | "warn" | "error" | "off";
  detail: string;
}

function Attention() {
  const { base, overview } = useAdmin();
  const [reports, setReports] = useState<ReportRow[] | null>(null);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const open = overview?.openReports ?? 0;
  useEffect(() => {
    void api<{ reports: ReportRow[] }>("/api/admin/reports")
      .then((r) => setReports(r.reports.filter((x) => x.status === "open").slice(0, 4)))
      .catch(() => setReports([]));
  }, [open]);
  useEffect(() => {
    void api<{ checks: Check[] }>("/api/admin/health")
      .then((r) => setChecks(r.checks))
      .catch(() => setChecks([]));
  }, []);
  const problems = (checks ?? []).filter((c) => c.status === "error" || c.status === "warn");
  return (
    <Card className="flex flex-col pb-3">
      <CardHeader
        title="Needs attention"
        subtitle="Open reports and service warnings"
        actions={
          <Link href={`${base}/reports`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-fg">
            View all <ArrowRight className="size-4" />
          </Link>
        }
      />
      <ul className="mt-3 flex-1 space-y-1 px-3">
        {reports === null || checks === null ? (
          [0, 1, 2].map((i) => (
            <li key={i} className="px-2 py-2">
              <Skeleton className="h-10" />
            </li>
          ))
        ) : reports.length === 0 && problems.length === 0 ? (
          <li>
            <EmptyState icon={<CircleCheck className="size-5 text-action" />} title="All clear">
              No open reports and every service answers.
            </EmptyState>
          </li>
        ) : (
          <>
            {reports.map((r) => (
              <li key={r.id}>
                <Link href={`${base}/reports`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-white/[0.04]">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-danger/10 text-danger">
                    <Flag className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold capitalize">{r.targetType} reported</span>
                    <span className="block truncate text-xs text-muted">
                      {r.reason} · {r.roomCode ?? "?"}
                    </span>
                  </span>
                  <Badge tone="coral">Open</Badge>
                </Link>
              </li>
            ))}
            {problems.map((c) => (
              <li key={c.id}>
                <Link href={`${base}/health`} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-white/[0.04]">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", c.status === "error" ? "bg-danger/10 text-danger" : "bg-reward/10 text-reward")}>
                    {c.id === "db" ? <Database className="size-4" /> : <TriangleAlert className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{c.label}</span>
                    <span className="block truncate text-xs text-muted">{c.detail}</span>
                  </span>
                  <Badge tone={c.status === "error" ? "coral" : "yellow"}>{c.status === "error" ? "Down" : "Warning"}</Badge>
                </Link>
              </li>
            ))}
          </>
        )}
      </ul>
      {overview && (
        <p className="mx-5 mt-2 flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Database className="size-3.5" /> Database
          </span>
          <span className="font-mono">{bytes(overview.dbBytes)} / 512 MB</span>
        </p>
      )}
    </Card>
  );
}
