"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Bot,
  CircleCheck,
  CircleSlash,
  Database,
  ExternalLink,
  Flag,
  FlaskConical,
  Gamepad2,
  HeartPulse,
  Loader2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Square,
  Trash2,
  TriangleAlert,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { PlayerAvatar } from "@/components/game/player-avatar";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Panel, SectionLabel } from "@/components/ui/panel";
import { api, ApiError } from "@/lib/client/api";
import { ACCENT_VAR, GAME_META, GAME_ORDER } from "@/lib/games/meta";
import type { GameType } from "@/lib/engine/types";
import type { CheckResult } from "@/lib/health-checks";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ types */

interface Overview {
  at: number;
  users: number;
  newUsers7d: number;
  rooms: { lobby: number; playing: number; completed: number; closed: number };
  onlinePlayers: number;
  onlineBots: number;
  eventsLastHour: number;
  eventsLastDay: number;
  openReports: number;
  completedParties: number;
  dbBytes: number;
}
interface RoomRow {
  id: string;
  code: string;
  name: string;
  status: string;
  locked: boolean;
  host: string | null;
  players: number;
  connected: number;
  bots: number;
  version: number | null;
  phase: string | null;
  game: string | null;
  lastEventAt: number | null;
  updatedAt: string;
}
interface RoomDetail {
  room: { id: string; code: string; name: string; status: string; locked: boolean; maxPlayers: number; createdAt: number; expiresAt: number };
  members: { id: string; nickname: string; avatar: string; role: string; status: string; ready: boolean; bot: boolean; guest: boolean; connected: boolean; lastSeenAt: number; score: number | null }[];
  party: { version: number; status: string; phase: string | null; paused: boolean; deadline: number | null; game: { type: string; phase: string; round: number | null } | null; gameIndex: number | null; totalGames: number | null } | null;
  events: { id: string; name: string; channel: string; version: number; at: number }[];
}
interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: number;
  providers: string[];
}
interface ReportRow {
  id: string;
  targetType: string;
  reason: string;
  status: string;
  createdAt: number;
  roomCode: string | null;
  roomName: string | null;
}

type Tab = "live" | "playtest" | "bots" | "health" | "users" | "reports";

/* --------------------------------------------------------------- helpers */

function ago(ts: number | null, now = Date.now()) {
  if (!ts) return "never";
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

function bytes(n: number) {
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function gameName(type: string | null | undefined) {
  if (!type) return null;
  return GAME_META[type as GameType]?.shortName ?? type;
}

function gameAccent(type: string | null | undefined) {
  const meta = type ? GAME_META[type as GameType] : undefined;
  return meta ? ACCENT_VAR[meta.accent] : "var(--pt-border)";
}

const STATUS_TONE: Record<string, "lime" | "cyan" | "yellow" | "dark"> = { playing: "lime", lobby: "cyan", completed: "yellow", closed: "dark" };

function Led({ on, warn, className }: { on: boolean; warn?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full border border-black",
        on ? (warn ? "bg-reward" : "bg-action shadow-[0_0_10px_var(--pt-action)]") : "bg-line",
        className,
      )}
    />
  );
}

/* ------------------------------------------------------------- component */

export function AdminConsole({ adminName }: { adminName: string }) {
  const [tab, setTab] = useState<Tab>("live");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [scope, setScope] = useState<"live" | "recent">("live");
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<{ overview: Overview; rooms: RoomRow[] }>(`/api/admin/live?scope=${scope}`);
      setOverview(data.overview);
      setRooms(data.rooms);
      setUpdatedAt(Date.now());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reach the server.");
    }
  }, [scope]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const tabs: { id: Tab; label: string; icon: typeof Activity; badge?: number }[] = [
    { id: "live", label: "Live", icon: Radio, badge: overview ? overview.rooms.lobby + overview.rooms.playing : undefined },
    { id: "playtest", label: "Playtest", icon: FlaskConical },
    { id: "bots", label: "Bot Lab", icon: Bot },
    { id: "health", label: "Health", icon: HeartPulse },
    { id: "users", label: "Users", icon: Users, badge: overview?.users },
    { id: "reports", label: "Reports", icon: Flag, badge: overview?.openReports || undefined },
  ];

  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionLabel>Admin · {adminName}</SectionLabel>
          <h1 className="mt-2 font-display text-4xl font-bold sm:text-5xl">
            Control <span className="text-action">Room</span>
          </h1>
        </div>
        <p className="flex items-center gap-2 font-mono text-xs text-muted" aria-live="polite">
          <Led on={!error} warn={Boolean(error)} />
          {error ? error : updatedAt ? `Synced ${ago(updatedAt)} · every 5s` : "Connecting…"}
        </p>
      </header>

      <StatGrid o={overview} />

      <nav className="mt-8 flex gap-2 overflow-x-auto pb-1" aria-label="Admin sections" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-2xl border-2 px-4 font-display text-sm font-bold uppercase tracking-wide transition-[transform,background-color]",
              tab === t.id ? "border-black bg-action text-ink shadow-hard-sm" : "border-line bg-surface text-fg hover:border-muted",
            )}
          >
            <t.icon className="size-4" />
            {t.label}
            {t.badge !== undefined && (
              <span className={cn("rounded-full px-1.5 font-mono text-[11px]", tab === t.id ? "bg-ink text-action" : "bg-elevated text-muted")}>{t.badge}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="mt-5">
        {tab === "live" && <LiveRooms rooms={rooms} loaded={updatedAt !== null} scope={scope} setScope={setScope} onOpen={setSelected} />}
        {tab === "playtest" && <Playtest />}
        {tab === "bots" && <BotLab rooms={rooms.filter((r) => r.status === "lobby" || r.status === "playing")} onChanged={load} />}
        {tab === "health" && <Health />}
        {tab === "users" && <UsersTab />}
        {tab === "reports" && <ReportsTab onChanged={load} />}
      </div>

      {selected && <RoomDrawer roomId={selected} onClose={() => setSelected(null)} onChanged={load} />}
    </div>
  );
}

/* ------------------------------------------------------------------ stats */

function StatGrid({ o }: { o: Overview | null }) {
  const tiles = [
    { label: "Players online", value: o?.onlinePlayers, sub: o ? `+${o.onlineBots} bots` : "", color: "text-action" },
    { label: "Parties live", value: o ? o.rooms.playing : undefined, sub: o ? `${o.rooms.lobby} in lobby` : "", color: "text-accent" },
    { label: "Events / hour", value: o?.eventsLastHour, sub: o ? `${o.eventsLastDay} today` : "", color: "text-info" },
    { label: "Parties done", value: o?.completedParties, sub: o ? `${o.rooms.closed} rooms closed` : "", color: "text-reward" },
    { label: "Users", value: o?.users, sub: o ? `+${o.newUsers7d} this week` : "", color: "text-brand" },
    { label: "Database", value: o ? bytes(o.dbBytes) : undefined, sub: "of 512 MB free tier", color: "text-fg" },
  ];
  return (
    <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {tiles.map((t) => (
        <Panel key={t.label} className="relative overflow-hidden p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{t.label}</p>
          {t.value === undefined ? (
            <span className="mt-2 block h-9 w-16 animate-pulse rounded-lg bg-elevated" />
          ) : (
            <p className={cn("mt-1 font-mono text-3xl font-bold tabular-nums", t.color)}>{t.value}</p>
          )}
          <p className="mt-0.5 truncate text-xs text-muted">{t.sub}</p>
        </Panel>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------- live rooms */

function LiveRooms({ rooms, loaded, scope, setScope, onOpen }: { rooms: RoomRow[]; loaded: boolean; scope: "live" | "recent"; setScope: (s: "live" | "recent") => void; onOpen: (id: string) => void }) {
  return (
    <Panel className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line p-4">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <Gamepad2 className="size-5 text-accent" /> {scope === "live" ? "Live parties" : "Recent rooms"}
        </h2>
        <div className="flex gap-1 rounded-2xl border-2 border-line bg-bg p-1" role="group" aria-label="Room filter">
          {(["live", "recent"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={scope === s}
              onClick={() => setScope(s)}
              className={cn("min-h-9 rounded-xl px-3 font-display text-xs font-bold uppercase", scope === s ? "bg-elevated text-fg" : "text-muted hover:text-fg")}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {!loaded ? (
        <div className="space-y-2 p-4" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-2xl bg-elevated" />
          ))}
        </div>
      ) : rooms.length === 0 ? (
        <p className="p-8 text-center text-muted">{scope === "live" ? "No parties running. Create one and drop some bots in from the Bot Lab." : "No rooms yet."}</p>
      ) : (
        <ul className="divide-y-2 divide-line">
          {rooms.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onOpen(r.id)}
                className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 p-4 text-left transition-colors hover:bg-elevated/60 focus-visible:bg-elevated/60 sm:grid-cols-[auto_minmax(0,1.4fr)_minmax(0,1fr)_auto_auto]"
              >
                <span className="grid size-12 place-items-center rounded-2xl border-2 border-black font-mono text-xs font-bold text-ink" style={{ background: gameAccent(r.game) === "var(--pt-border)" ? "var(--pt-elevated)" : gameAccent(r.game), color: r.game ? undefined : "var(--pt-text)" }}>
                  {r.code}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-base font-bold">{r.name}</span>
                  <span className="block truncate text-xs text-muted">host {r.host ?? "?"} · active {ago(r.lastEventAt ?? new Date(r.updatedAt).getTime())}</span>
                </span>
                <span className="hidden min-w-0 text-sm sm:block">
                  {r.game ? (
                    <span className="truncate font-bold" style={{ color: gameAccent(r.game) }}>
                      {gameName(r.game)}
                    </span>
                  ) : (
                    <span className="text-muted">{r.phase ? r.phase.replaceAll("_", " ").toLowerCase() : "waiting"}</span>
                  )}
                  {r.version !== null && <span className="ml-2 font-mono text-xs text-muted">v{r.version}</span>}
                </span>
                <span className="flex items-center gap-1.5 font-mono text-sm tabular-nums" title={`${r.connected} connected of ${r.players}`}>
                  <Led on={r.connected > 0} />
                  {r.connected}/{r.players}
                  {r.bots > 0 && (
                    <span className="ml-1 inline-flex items-center gap-0.5 text-info">
                      <Bot className="size-3.5" />
                      {r.bots}
                    </span>
                  )}
                </span>
                <Chip tone={STATUS_TONE[r.status] ?? "dark"} className="hidden sm:inline-flex">
                  {r.status}
                </Chip>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------ room drawer */

function RoomDrawer({ roomId, onClose, onChanged }: { roomId: string; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<RoomDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      setD(await api<RoomDetail>(`/api/admin/rooms/${roomId}`));
      setNow(Date.now());
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Failed to load");
    }
  }, [roomId]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(() => void load(), 3000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    ref.current?.focus();
    return () => {
      clearTimeout(first);
      clearInterval(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [load, onClose]);

  async function close() {
    if (!confirm("Close this party for everyone? Players will be sent out of the room.")) return;
    setBusy(true);
    try {
      await api(`/api/admin/rooms/${roomId}`, { body: { action: "close" } });
      await load();
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-[2px]" onClick={onClose}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Party inspector"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-xl animate-[pt-slide-in_0.22s_cubic-bezier(0.2,0.9,0.3,1)] flex-col overflow-y-auto border-l-2 border-black bg-bg outline-none"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b-2 border-line bg-bg/95 p-4 backdrop-blur">
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted">PARTY INSPECTOR</p>
            <h2 className="truncate font-display text-2xl font-bold">{d?.room.name ?? "Loading…"}</h2>
          </div>
          <Button variant="surface" size="icon" onClick={onClose} aria-label="Close inspector">
            <X />
          </Button>
        </div>
        {err && <p className="m-4 rounded-2xl border-2 border-danger p-3 text-danger">{err}</p>}
        {!d ? (
          <div className="grid flex-1 place-items-center">
            <Loader2 className="size-8 animate-spin text-muted" />
          </div>
        ) : (
          <div className="space-y-5 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone={STATUS_TONE[d.room.status] ?? "dark"}>{d.room.status}</Chip>
              <Chip>
                code <span className="font-mono text-reward">{d.room.code}</span>
              </Chip>
              {d.room.locked && <Chip tone="coral">locked</Chip>}
              {d.party && <Chip>v{d.party.version}</Chip>}
            </div>

            {d.party && (
              <Panel className="p-4" accent={d.party.game ? gameAccent(d.party.game.type) : undefined}>
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Now playing</p>
                <p className="mt-1 font-display text-2xl font-bold" style={{ color: d.party.game ? gameAccent(d.party.game.type) : undefined }}>
                  {d.party.game ? gameName(d.party.game.type) : (d.party.phase ?? "").replaceAll("_", " ")}
                </p>
                <p className="mt-1 font-mono text-sm text-muted">
                  {d.party.game && `${d.party.game.phase}${d.party.game.round ? ` · round ${d.party.game.round}` : ""} · `}
                  game {(d.party.gameIndex ?? 0) + 1}/{d.party.totalGames ?? "?"}
                  {d.party.paused && " · PAUSED"}
                  {d.party.deadline && ` · ${Math.max(0, Math.round((d.party.deadline - now) / 1000))}s left`}
                </p>
              </Panel>
            )}

            <section>
              <h3 className="mb-2 font-display text-sm font-bold uppercase tracking-wide text-muted">
                Players ({d.members.filter((m) => m.status === "active").length}/{d.room.maxPlayers})
              </h3>
              <ul className="space-y-2">
                {d.members.map((m) => (
                  <li key={m.id} className={cn("flex items-center gap-3 rounded-2xl border-2 border-line bg-surface p-2.5", m.status !== "active" && "opacity-50")}>
                    <PlayerAvatar avatar={m.avatar} name={m.nickname} size={36} connected={m.status === "active" ? m.connected : undefined} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{m.nickname}</span>
                      <span className="block font-mono text-[11px] text-muted">
                        {m.role}
                        {m.bot ? " · bot" : m.guest ? " · guest" : " · account"}
                        {m.status !== "active" ? ` · ${m.status}` : ` · seen ${ago(m.lastSeenAt, now)}`}
                        {!d.party && m.ready ? " · ready" : ""}
                      </span>
                    </span>
                    {m.score !== null && <span className="font-mono text-lg font-bold text-reward tabular-nums">{m.score}</span>}
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h3 className="mb-2 font-display text-sm font-bold uppercase tracking-wide text-muted">Event stream</h3>
              <ol className="max-h-80 overflow-y-auto rounded-2xl border-2 border-line bg-black/30 p-3 font-mono text-xs">
                {d.events.length === 0 && <li className="text-muted">No events yet.</li>}
                {d.events.map((e) => (
                  <li key={e.id} className="flex gap-2 py-0.5">
                    <span className="w-16 shrink-0 text-muted">{ago(e.at, now)}</span>
                    <span className={cn("w-14 shrink-0", e.channel === "room" ? "text-info" : e.channel === "host" ? "text-reward" : "text-accent")}>{e.channel}</span>
                    <span className="truncate text-fg">{e.name}</span>
                    {e.version > 0 && <span className="ml-auto text-muted">v{e.version}</span>}
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-xs text-muted">Admins see the same public projection as players. Anonymous authors, ballots and secret roles are never shown.</p>
            </section>

            <div className="flex flex-wrap gap-2 border-t-2 border-line pt-4">
              <Button asChild variant="surface" size="sm">
                <Link href={`/party/${d.room.id}`} target="_blank">
                  <ExternalLink /> Open as me
                </Link>
              </Button>
              {d.room.status !== "closed" && (
                <Button variant="danger" size="sm" onClick={close} disabled={busy}>
                  <CircleSlash /> Close party
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- playtest */

function Playtest() {
  const router = useRouter();
  const [rounds, setRounds] = useState<Record<GameType, number>>(
    () => Object.fromEntries(GAME_ORDER.map((g) => [g, Math.min(GAME_META[g].defaultRounds, 3)])) as Record<GameType, number>,
  );
  const [bots, setBots] = useState(4);
  const [skipLobby, setSkipLobby] = useState(true);
  const [busy, setBusy] = useState<GameType | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function play(gameType: GameType) {
    setBusy(gameType);
    setError(null);
    try {
      const n = Math.max(bots, GAME_META[gameType].minPlayers - 1);
      const r = await api<{ roomId: string }>("/api/admin/playtest", { body: { gameType, rounds: rounds[gameType], bots: n, start: skipLobby } });
      router.push(`/party/${r.roomId}?playtest=1`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't start the playtest.");
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <Panel className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            <FlaskConical className="size-5 text-accent" /> Playtest a game
          </h2>
          <p className="mt-1 text-sm text-muted">
            Starts a one-game party with you as host and bots as the other players, then takes you into it. Bots play through the same validated commands as phones, driven from your party tab (pause or speed them up from the
            bottom-left pill). Pause, skip and end work as in a real party.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <label className="block w-40">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Bots: {bots}</span>
            <input type="range" min={1} max={8} step={1} value={bots} onChange={(e) => setBots(Number(e.target.value))} className="mt-3 w-full accent-[var(--pt-action)]" />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
            <input type="checkbox" checked={skipLobby} onChange={(e) => setSkipLobby(e.target.checked)} className="size-4 accent-[var(--pt-action)]" />
            Skip the lobby
          </label>
        </div>
      </Panel>
      {error && (
        <p role="alert" className="rounded-2xl border-2 border-danger p-3 text-sm text-danger">
          {error}
        </p>
      )}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {GAME_ORDER.map((g) => {
          const meta = GAME_META[g];
          const accent = ACCENT_VAR[meta.accent];
          const n = Math.max(bots, meta.minPlayers - 1);
          return (
            <li key={g} className="flex flex-col overflow-hidden rounded-3xl border-2 bg-surface" style={{ borderColor: accent, boxShadow: "5px 5px 0 0 #000" }}>
              <div className="relative aspect-[460/240] overflow-hidden bg-elevated">
                <Image src={meta.cover} alt="" fill sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw" className="object-cover" />
              </div>
              <div className="flex flex-1 flex-col gap-3 p-4">
                <div>
                  <h3 className="font-display text-lg font-bold">{meta.name}</h3>
                  <p className="text-sm text-muted">{meta.tagline}</p>
                </div>
                <div className="mt-auto flex flex-wrap items-end justify-between gap-3">
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wide text-muted">Rounds</span>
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
                  <Button onClick={() => play(g)} disabled={busy !== null}>
                    {busy === g ? <Loader2 className="animate-spin" /> : <Play />} Play
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- bot lab */

interface LogLine {
  id: number;
  at: number;
  text: string;
  ok: boolean;
}

function BotLab({ rooms, onChanged }: { rooms: RoomRow[]; onChanged: () => void }) {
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
      onChanged();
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
      onChanged();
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
    <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_1fr]">
      <Panel className="space-y-5">
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            <Bot className="size-5 text-info" /> Bot Lab
          </h2>
          <p className="mt-1 text-sm text-muted">
            Bots join as real players and play every game through the same validated commands as phones do. Your browser drives them, so it works on Vercel with no background workers.
          </p>
        </div>

        <ol className="space-y-1.5 text-sm">
          <li>
            <span className="font-mono text-action">1</span> Create a party at{" "}
            <Link href="/create-party" className="font-bold underline decoration-action underline-offset-4">
              /create-party
            </Link>
          </li>
          <li>
            <span className="font-mono text-action">2</span> Add bots, then press Run
          </li>
          <li>
            <span className="font-mono text-action">3</span> Start the party from your lobby and play along
          </li>
        </ol>

        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Party code</span>
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC123" maxLength={8} className="mt-1 font-mono text-lg tracking-[0.3em]" autoCapitalize="characters" />
        </label>
        {rooms.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {rooms.slice(0, 6).map((r) => (
              <button key={r.id} type="button" onClick={() => setCode(r.code)} className={cn("rounded-full border-2 px-2.5 py-1 font-mono text-xs", target === r.code ? "border-action text-action" : "border-line text-muted hover:text-fg")}>
                {r.code} · {r.name.slice(0, 14)}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Bots</span>
            <Input type="number" min={1} max={8} value={count} onChange={(e) => setCount(Math.min(8, Math.max(1, Number(e.target.value) || 1)))} className="mt-1 font-mono" />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Speed {Math.round(eagerness * 100)}%</span>
            <input type="range" min={0.2} max={1} step={0.1} value={eagerness} onChange={(e) => setEagerness(Number(e.target.value))} className="mt-3 w-full accent-[var(--pt-action)]" />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={add} disabled={busy || running} variant="info">
            <Plus /> Add bots
          </Button>
          {running ? (
            <Button onClick={stop} variant="reward">
              <Square /> Stop
            </Button>
          ) : (
            <Button onClick={start} disabled={busy}>
              <Play /> Run
            </Button>
          )}
          <Button onClick={remove} disabled={busy} variant="surface">
            <Trash2 /> Remove
          </Button>
        </div>
      </Panel>

      <Panel className="flex min-h-[420px] flex-col p-0">
        <div className="flex items-center justify-between gap-3 border-b-2 border-line p-4">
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
      </Panel>
    </div>
  );
}

/* ----------------------------------------------------------------- health */

const CHECK_ICON = { ok: CircleCheck, warn: TriangleAlert, error: XCircle, off: CircleSlash } as const;
const CHECK_TONE = { ok: "text-action", warn: "text-reward", error: "text-danger", off: "text-muted" } as const;

function Health() {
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
  return (
    <Panel className="p-0">
      <div className="flex items-center justify-between gap-3 border-b-2 border-line p-4">
        <h2 className="flex items-center gap-2 font-display text-xl font-bold">
          <Database className="size-5 text-info" /> Services
        </h2>
        <Button variant="surface" size="sm" onClick={run} disabled={loading}>
          <RefreshCw className={cn(loading && "animate-spin")} /> Re-check
        </Button>
      </div>
      <ul className="divide-y-2 divide-line">
        {!checks && Array.from({ length: 6 }, (_, i) => <li key={i} className="m-4 h-10 animate-pulse rounded-xl bg-elevated" />)}
        {checks?.map((c) => {
          const Icon = CHECK_ICON[c.status];
          return (
            <li key={c.id} className="flex items-start gap-3 p-4">
              <Icon className={cn("mt-0.5 size-5 shrink-0", CHECK_TONE[c.status])} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{c.label}</span>
                <span className="block break-words text-sm text-muted">{c.detail}</span>
              </span>
              {c.ms !== undefined && <span className="font-mono text-xs text-muted">{c.ms}ms</span>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ------------------------------------------------------------------ users */

function UsersTab() {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  useEffect(() => {
    void api<{ users: UserRow[] }>("/api/admin/users").then((r) => setUsers(r.users));
  }, []);
  return (
    <Panel className="overflow-x-auto p-0">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-b-2 border-line text-[11px] uppercase tracking-[0.14em] text-muted">
          <tr>
            <th className="p-4">Name</th>
            <th className="p-4">Email</th>
            <th className="p-4">Login</th>
            <th className="p-4">Joined</th>
          </tr>
        </thead>
        <tbody className="divide-y-2 divide-line">
          {!users && (
            <tr>
              <td colSpan={4} className="p-8 text-center text-muted">
                <Loader2 className="mx-auto size-6 animate-spin" />
              </td>
            </tr>
          )}
          {users?.map((u) => (
            <tr key={u.id}>
              <td className="p-4 font-bold">
                {u.name} {u.role === "admin" && <Chip tone="lime" className="ml-1 px-2 py-0 text-[10px]">admin</Chip>}
              </td>
              <td className="max-w-56 truncate p-4 text-muted">{u.email}</td>
              <td className="p-4 font-mono text-xs">{u.providers.join(", ") || "—"}</td>
              <td className="p-4 text-muted">{ago(u.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

/* ---------------------------------------------------------------- reports */

function ReportsTab({ onChanged }: { onChanged: () => void }) {
  const [reports, setReports] = useState<ReportRow[] | null>(null);
  const load = useCallback(() => api<{ reports: ReportRow[] }>("/api/admin/reports").then((r) => setReports(r.reports)), []);
  useEffect(() => void load(), [load]);
  async function set(id: string, status: "reviewed" | "dismissed") {
    await api("/api/admin/reports", { body: { id, status } });
    await load();
    onChanged();
  }
  if (!reports) return <Panel className="h-40 animate-pulse" />;
  if (reports.length === 0) return <Panel className="p-8 text-center text-muted">No reports. The parties are behaving.</Panel>;
  return (
    <ul className="space-y-2">
      {reports.map((r) => (
        <li key={r.id}>
          <Panel className={cn("flex flex-wrap items-center gap-3 p-4", r.status !== "open" && "opacity-60")}>
            <Flag className={cn("size-5", r.status === "open" ? "text-danger" : "text-muted")} />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">
                {r.targetType} · <span className="font-normal text-muted">{r.reason}</span>
              </span>
              <span className="block font-mono text-xs text-muted">
                {r.roomCode} {r.roomName} · {ago(r.createdAt)} · {r.status}
              </span>
            </span>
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
          </Panel>
        </li>
      ))}
    </ul>
  );
}
