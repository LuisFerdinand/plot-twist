"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck, CircleSlash, Database, Flag, FlaskConical, HeartPulse, Loader2, Play, Plus, RefreshCw, Square, Trash2, TriangleAlert, Users, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/client/api";
import { ACCENT_VAR, GAME_META, GAME_ORDER } from "@/lib/games/meta";
import type { GameType } from "@/lib/engine/types";
import type { CheckResult } from "@/lib/health-checks";
import { cn } from "@/lib/utils";
import { useAdmin } from "./admin-context";
import { ago, Badge, Card, CardHeader, EmptyState, Led, PageHeader, Skeleton } from "./ui";

/** Where "Back to admin" in a playtest party should go (the console path may be private). */
export const ADMIN_RETURN_KEY = "pt:admin-return";

/* --------------------------------------------------------------- playtest */

export function PlaytestPage() {
  const router = useRouter();
  const { base } = useAdmin();
  const [rounds, setRounds] = useState<Record<GameType, number>>(
    () => Object.fromEntries(GAME_ORDER.map((g) => [g, Math.min(GAME_META[g].defaultRounds, 3)])) as Record<GameType, number>,
  );
  const [bots, setBots] = useState(4);
  const [skipLobby, setSkipLobby] = useState(true);
  const [busy, setBusy] = useState<GameType | null>(null);
  const [error, setError] = useState<string | null>(null);
  // cacheComponents keeps this page alive (hidden by <Activity>) while the
  // playtest runs. Clear the spinner when it hides so "Back to admin" finds
  // the Play buttons usable instead of stuck until a reload.
  useLayoutEffect(() => () => setBusy(null), []);

  async function play(gameType: GameType) {
    setBusy(gameType);
    setError(null);
    try {
      const n = Math.max(bots, GAME_META[gameType].minPlayers - 1);
      const r = await api<{ roomId: string }>("/api/admin/playtest", { body: { gameType, rounds: rounds[gameType], bots: n, start: skipLobby } });
      try {
        sessionStorage.setItem(ADMIN_RETURN_KEY, `${base}/playtest`);
      } catch {
        /* storage unavailable: the link falls back to history */
      }
      router.push(`/party/${r.roomId}?playtest=1`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't start the playtest.");
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Playtest"
        subtitle="Starts a one-game party with you as host and bots as the other players, then takes you into it. Bots play through the same validated commands as phones, driven from your party tab."
      />
      <Card className="mb-4 flex flex-wrap items-center justify-between gap-4 p-5">
        <p className="flex items-center gap-2 text-sm text-muted">
          <FlaskConical className="size-4 text-accent" /> Pause, skip and end work as in a real party. The party uses its own question language setting.
        </p>
        <div className="flex flex-wrap items-center gap-5">
          <label className="block w-40">
            <span className="text-xs font-semibold text-muted">Bots: {bots}</span>
            <input type="range" min={1} max={8} step={1} value={bots} onChange={(e) => setBots(Number(e.target.value))} className="mt-2 w-full accent-[var(--pt-action)]" />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={skipLobby} onChange={(e) => setSkipLobby(e.target.checked)} className="size-4 accent-[var(--pt-action)]" />
            Skip the lobby
          </label>
        </div>
      </Card>
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
          {error}
        </p>
      )}
      <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {GAME_ORDER.map((g) => {
          const meta = GAME_META[g];
          const accent = ACCENT_VAR[meta.accent];
          const n = Math.max(bots, meta.minPlayers - 1);
          return (
            <li key={g}>
              <Card className="flex h-full flex-col overflow-hidden">
                <div className="relative aspect-[460/240] overflow-hidden bg-elevated">
                  <Image src={meta.cover} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1536px) 50vw, 33vw" className="object-cover" />
                  <span className="absolute inset-x-0 bottom-0 h-1" style={{ background: accent }} />
                </div>
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div>
                    <h3 className="font-display text-lg font-bold">{meta.name}</h3>
                    <p className="text-sm text-muted">{meta.tagline}</p>
                  </div>
                  <div className="mt-auto flex flex-wrap items-end justify-between gap-3">
                    <label className="block">
                      <span className="text-xs font-semibold text-muted">Rounds</span>
                      <Input
                        type="number"
                        min={1}
                        max={meta.maxRounds}
                        value={rounds[g]}
                        disabled={meta.maxRounds === 1}
                        onChange={(e) => setRounds((r) => ({ ...r, [g]: Math.min(meta.maxRounds, Math.max(1, Number(e.target.value) || 1)) }))}
                        className="mt-1 w-24 font-mono"
                      />
                    </label>
                    <span className="pb-2 font-mono text-xs text-muted">
                      you + {n} bot{n === 1 ? "" : "s"}
                    </span>
                    <Button onClick={() => play(g)} disabled={busy !== null} size="sm">
                      {busy === g ? <Loader2 className="animate-spin" /> : <Play />} Play
                    </Button>
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* ---------------------------------------------------------------- bot lab */

interface LogLine {
  id: number;
  at: number;
  text: string;
  ok: boolean;
}

export function BotLabPage() {
  const { liveRooms, refresh, base } = useAdmin();
  const rooms = liveRooms.filter((r) => r.status === "lobby" || r.status === "playing");
  const [code, setCode] = useState("");
  const [count, setCount] = useState(3);
  const [eagerness, setEagerness] = useState(0.7);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<string | null>(null);
  const [log, setLog] = useState<LogLine[]>([]);
  const seq = useRef(0);
  const runningRef = useRef(false);

  const push = useCallback((text: string, ok = true) => {
    setLog((l) => [{ id: ++seq.current, at: Date.now(), text, ok }, ...l].slice(0, 120));
  }, []);

  const target = code.trim().toUpperCase();

  async function call(body: Record<string, unknown>) {
    return api<{ roomId: string; added?: number; removed?: number; log?: { bot: string; did: string; ok: boolean }[]; phase?: string | null; bots?: number }>("/api/admin/bots", {
      body: { code: target, ...body },
    });
  }

  async function add() {
    if (!target) return push("Enter a party code first.", false);
    setBusy(true);
    try {
      const r = await call({ action: "add", count });
      push(`Added ${r.added} bot(s) to ${target}.`);
      void refresh();
    } catch (e) {
      push(e instanceof ApiError ? e.message : "Failed", false);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!target) return;
    stop();
    setBusy(true);
    try {
      const r = await call({ action: "remove" });
      push(`Removed ${r.removed} bot(s).`);
      void refresh();
    } catch (e) {
      push(e instanceof ApiError ? e.message : "Failed", false);
    } finally {
      setBusy(false);
    }
  }

  function stop() {
    runningRef.current = false;
    setRunning(false);
  }

  async function start() {
    if (!target) return push("Enter a party code first.", false);
    runningRef.current = true;
    setRunning(true);
    push(`Bots running in ${target}. Play along from your phone or another tab.`);
    while (runningRef.current) {
      const t0 = Date.now();
      try {
        const r = await call({ action: "tick", eagerness });
        setPhase(r.phase ?? null);
        for (const l of r.log ?? []) push(`${l.bot}: ${l.did}`, l.ok);
        if (r.phase === "PARTY_COMPLETE") {
          push("Party complete. Bots stopped.");
          stop();
        }
      } catch (e) {
        push(e instanceof ApiError ? e.message : "Tick failed", false);
        if (e instanceof ApiError && e.status === 404) stop();
      }
      await new Promise((res) => setTimeout(res, Math.max(400, 1500 - (Date.now() - t0))));
    }
  }

  useEffect(() => () => void (runningRef.current = false), []);

  return (
    <>
      <PageHeader title="Bot Lab" subtitle="Bots join as real players and play every game through the same validated commands as phones do. Your browser drives them, so it works on Vercel with no background workers." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_1fr]">
        <Card className="space-y-5 p-5">
          <ol className="space-y-1.5 text-sm text-muted">
            <li>
              <span className="mr-1 font-mono text-action">1</span> Create a party at{" "}
              <Link href="/create-party" className="font-semibold text-fg underline decoration-action underline-offset-4">
                /create-party
              </Link>{" "}
              or{" "}
              <Link href={`${base}/playtest`} className="font-semibold text-fg underline decoration-action underline-offset-4">
                playtest
              </Link>
            </li>
            <li>
              <span className="mr-1 font-mono text-action">2</span> Add bots, then press Run
            </li>
            <li>
              <span className="mr-1 font-mono text-action">3</span> Start the party from your lobby and play along
            </li>
          </ol>

          <label className="block">
            <span className="text-xs font-semibold text-muted">Party code</span>
            <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC123" maxLength={8} className="mt-1 font-mono text-lg tracking-[0.3em]" autoCapitalize="characters" />
          </label>
          {rooms.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {rooms.slice(0, 6).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setCode(r.code)}
                  className={cn("rounded-lg border px-2.5 py-1 font-mono text-xs", target === r.code ? "border-action text-action" : "border-white/10 text-muted hover:text-fg")}
                >
                  {r.code} · {r.name.slice(0, 14)}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-muted">Bots</span>
              <Input type="number" min={1} max={8} value={count} onChange={(e) => setCount(Math.min(8, Math.max(1, Number(e.target.value) || 1)))} className="mt-1 font-mono" />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-muted">Speed {Math.round(eagerness * 100)}%</span>
              <input type="range" min={0.2} max={1} step={0.1} value={eagerness} onChange={(e) => setEagerness(Number(e.target.value))} className="mt-3 w-full accent-[var(--pt-action)]" />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={add} disabled={busy || running} variant="info" size="sm">
              <Plus /> Add bots
            </Button>
            {running ? (
              <Button onClick={stop} variant="reward" size="sm">
                <Square /> Stop
              </Button>
            ) : (
              <Button onClick={start} disabled={busy} size="sm">
                <Play /> Run
              </Button>
            )}
            <Button onClick={remove} disabled={busy} variant="surface" size="sm">
              <Trash2 /> Remove
            </Button>
          </div>
        </Card>

        <Card className="flex min-h-[420px] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] p-4">
            <h3 className="flex items-center gap-2 font-display font-bold">
              <Led on={running} /> {running ? "Running" : "Idle"}
            </h3>
            <span className="truncate font-mono text-xs text-muted">{phase ?? "no party selected"}</span>
          </div>
          <ol className="flex-1 overflow-y-auto p-4 font-mono text-xs" aria-live="polite">
            {log.length === 0 && <li className="text-muted">Bot activity shows up here.</li>}
            {log.map((l) => (
              <li key={l.id} className={cn("flex gap-2 py-0.5", l.ok ? "text-fg" : "text-danger")}>
                <span className="shrink-0 text-muted">{new Date(l.at).toLocaleTimeString([], { hour12: false })}</span>
                <span className="break-all">{l.text}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </>
  );
}

/* ----------------------------------------------------------------- health */

const CHECK_ICON = { ok: CircleCheck, warn: TriangleAlert, error: XCircle, off: CircleSlash } as const;
const CHECK_TONE = { ok: "text-action bg-action/10", warn: "text-reward bg-reward/10", error: "text-danger bg-danger/10", off: "text-muted bg-white/5" } as const;
const CHECK_LABEL = { ok: "Healthy", warn: "Warning", error: "Down", off: "Not configured" } as const;
const CHECK_BADGE = { ok: "lime", warn: "yellow", error: "coral", off: "muted" } as const;

export function HealthPage() {
  const [checks, setChecks] = useState<CheckResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const run = useCallback(async () => {
    setLoading(true);
    try {
      setChecks((await api<{ checks: CheckResult[] }>("/api/admin/health")).checks);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(run, 0);
    return () => clearTimeout(first);
  }, [run]);
  const ok = checks?.filter((c) => c.status === "ok").length ?? 0;
  return (
    <>
      <PageHeader
        title="Health"
        subtitle="Live checks against every configured service and secret."
        actions={
          <Button variant="surface" size="sm" onClick={run} disabled={loading}>
            <RefreshCw className={cn(loading && "animate-spin")} /> Re-check
          </Button>
        }
      />
      <Card>
        <CardHeader icon={<HeartPulse className="size-4 text-info" />} title="Services" subtitle={checks ? `${ok} of ${checks.length} healthy` : "Checking…"} />
        <ul className="mt-3 divide-y divide-white/[0.05]">
          {!checks &&
            Array.from({ length: 6 }, (_, i) => (
              <li key={i} className="px-5 py-3">
                <Skeleton className="h-10" />
              </li>
            ))}
          {checks?.map((c) => {
            const Icon = c.id === "db" ? Database : CHECK_ICON[c.status];
            return (
              <li key={c.id} className="flex items-start gap-3 px-5 py-4">
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", CHECK_TONE[c.status])}>
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{c.label}</span>
                  <span className="block break-words text-sm text-muted">{c.detail}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={CHECK_BADGE[c.status]}>{CHECK_LABEL[c.status]}</Badge>
                  {c.ms !== undefined && <span className="font-mono text-xs text-muted">{c.ms}ms</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ users */

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: number;
  providers: string[];
}

export function UsersPage() {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    void api<{ users: UserRow[] }>("/api/admin/users").then((r) => setUsers(r.users));
  }, []);
  const query = q.trim().toLowerCase();
  const shown = users?.filter((u) => !query || u.name.toLowerCase().includes(query) || u.email.toLowerCase().includes(query));
  return (
    <>
      <PageHeader title="Users" subtitle="The 100 most recent accounts." />
      <Card>
        <CardHeader
          icon={<Users className="size-4 text-accent" />}
          title="Accounts"
          subtitle={users ? `${users.length} shown` : "Loading…"}
          actions={<Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" className="h-10 w-56 text-sm" aria-label="Search users" />}
        />
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
              <tr className="border-b border-white/[0.06]">
                <th className="px-5 py-3 font-semibold">Name</th>
                <th className="px-3 py-3 font-semibold">Email</th>
                <th className="px-3 py-3 font-semibold">Login</th>
                <th className="px-5 py-3 text-right font-semibold">Joined</th>
              </tr>
            </thead>
            <tbody>
              {!shown &&
                [0, 1, 2, 3].map((i) => (
                  <tr key={i}>
                    <td colSpan={4} className="px-5 py-2">
                      <Skeleton className="h-9" />
                    </td>
                  </tr>
                ))}
              {shown?.map((u) => (
                <tr key={u.id} className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.03]">
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-3">
                      <span className="grid size-8 place-items-center rounded-lg bg-brand/20 font-display text-xs font-bold text-brand">{u.name.slice(0, 2).toUpperCase()}</span>
                      <span className="font-semibold">{u.name}</span>
                      {u.role === "admin" && <Badge tone="lime">admin</Badge>}
                    </span>
                  </td>
                  <td className="max-w-56 truncate px-3 py-3 text-muted">{u.email}</td>
                  <td className="px-3 py-3 font-mono text-xs">{u.providers.join(", ") || "—"}</td>
                  <td className="px-5 py-3 text-right text-muted">{ago(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown && shown.length === 0 && <EmptyState title="No matching users" />}
        </div>
      </Card>
    </>
  );
}

/* ---------------------------------------------------------------- reports */

interface ReportRow {
  id: string;
  targetType: string;
  reason: string;
  status: string;
  createdAt: number;
  roomCode: string | null;
  roomName: string | null;
}

export function ReportsPage() {
  const { refresh } = useAdmin();
  const [reports, setReports] = useState<ReportRow[] | null>(null);
  const load = useCallback(() => api<{ reports: ReportRow[] }>("/api/admin/reports").then((r) => setReports(r.reports)), []);
  useEffect(() => void load(), [load]);
  async function set(id: string, status: "reviewed" | "dismissed") {
    await api("/api/admin/reports", { body: { id, status } });
    await load();
    void refresh();
  }
  const open = reports?.filter((r) => r.status === "open").length ?? 0;
  return (
    <>
      <PageHeader title="Reports" subtitle="Cards, answers and players flagged from inside parties." />
      <Card>
        <CardHeader icon={<Flag className="size-4 text-danger" />} title="Report queue" subtitle={reports ? `${open} open · ${reports.length} total` : "Loading…"} />
        <div className="mt-3">
          {!reports ? (
            <div className="space-y-2 px-5 pb-5">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : reports.length === 0 ? (
            <EmptyState icon={<CircleCheck className="size-5 text-action" />} title="No reports">
              The parties are behaving.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-white/[0.05]">
              {reports.map((r) => (
                <li key={r.id} className={cn("flex flex-wrap items-center gap-3 px-5 py-4", r.status !== "open" && "opacity-60")}>
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", r.status === "open" ? "bg-danger/10 text-danger" : "bg-white/5 text-muted")}>
                    <Flag className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold capitalize">
                      {r.targetType} <span className="font-normal normal-case text-muted">· {r.reason}</span>
                    </span>
                    <span className="block font-mono text-xs text-muted">
                      {r.roomCode} {r.roomName} · {ago(r.createdAt)}
                    </span>
                  </span>
                  <Badge tone={r.status === "open" ? "coral" : r.status === "reviewed" ? "lime" : "muted"}>{r.status}</Badge>
                  {r.status === "open" && (
                    <span className="flex gap-2">
                      <Button size="sm" variant="action" onClick={() => set(r.id, "reviewed")}>
                        Reviewed
                      </Button>
                      <Button size="sm" variant="surface" onClick={() => set(r.id, "dismissed")}>
                        Dismiss
                      </Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </>
  );
}

