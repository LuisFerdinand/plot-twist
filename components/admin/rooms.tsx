"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bot, CircleSlash, ExternalLink, Gamepad2, Loader2, Radio, X } from "lucide-react";
import { PlayerAvatar } from "@/components/game/player-avatar";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/client/api";
import { cn } from "@/lib/utils";
import { useAdmin, type RoomRow } from "./admin-context";
import { ago, Badge, Card, CardHeader, EmptyState, gameAccent, gameName, Led, PageHeader, Segmented, Skeleton, STATUS_TONE } from "./ui";

interface RoomDetail {
  room: { id: string; code: string; name: string; status: string; locked: boolean; maxPlayers: number; createdAt: number; expiresAt: number };
  members: { id: string; nickname: string; avatar: string; role: string; status: string; ready: boolean; bot: boolean; guest: boolean; connected: boolean; lastSeenAt: number; score: number | null }[];
  party: { version: number; status: string; phase: string | null; paused: boolean; deadline: number | null; game: { type: string; phase: string; round: number | null } | null; gameIndex: number | null; totalGames: number | null } | null;
  events: { id: string; name: string; channel: string; version: number; at: number }[];
}

/* ------------------------------------------------------------- room table */

export function RoomsTable({ rooms, loaded, empty, limit }: { rooms: RoomRow[]; loaded: boolean; empty: React.ReactNode; limit?: number }) {
  const { inspect } = useAdmin();
  const shown = limit ? rooms.slice(0, limit) : rooms;
  if (!loaded)
    return (
      <div className="space-y-2 p-5" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-12" />
        ))}
      </div>
    );
  if (rooms.length === 0) return <>{empty}</>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
          <tr className="border-b border-white/[0.06]">
            <th className="px-5 py-3 font-semibold">Party</th>
            <th className="px-3 py-3 font-semibold">Status</th>
            <th className="px-3 py-3 font-semibold">Now playing</th>
            <th className="px-3 py-3 font-semibold">Players</th>
            <th className="px-5 py-3 text-right font-semibold">Last activity</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const fill = r.players ? Math.round((r.connected / r.players) * 100) : 0;
            return (
              <tr key={r.id} className="group cursor-pointer border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.03]" onClick={() => inspect(r.id)}>
                <td className="px-5 py-3">
                  <button type="button" className="flex items-center gap-3 text-left outline-none" onClick={() => inspect(r.id)} aria-label={`Inspect party ${r.code}`}>
                    <span
                      className="grid size-10 shrink-0 place-items-center rounded-xl font-mono text-[10px] font-bold text-ink"
                      style={{ background: r.game ? gameAccent(r.game) : "var(--pt-elevated)", color: r.game ? undefined : "var(--pt-text)" }}
                    >
                      {r.code.slice(0, 3)}
                    </span>
                    <span className="min-w-0">
                      <span className="block max-w-52 truncate font-semibold text-fg">{r.name}</span>
                      <span className="block font-mono text-xs text-muted">
                        {r.code} · host {r.host ?? "?"}
                      </span>
                    </span>
                  </button>
                </td>
                <td className="px-3 py-3">
                  <Badge tone={STATUS_TONE[r.status] ?? "muted"}>{r.status}</Badge>
                  {r.locked && (
                    <Badge tone="coral" className="ml-1">
                      locked
                    </Badge>
                  )}
                </td>
                <td className="px-3 py-3">
                  {r.game ? (
                    <span className="inline-flex items-center gap-2 font-medium">
                      <span className="size-2 rounded-full" style={{ background: gameAccent(r.game) }} />
                      {gameName(r.game)}
                    </span>
                  ) : (
                    <span className="text-muted">{r.phase ? r.phase.replaceAll("_", " ").toLowerCase() : "waiting"}</span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs tabular-nums" title={`${r.connected} connected of ${r.players}`}>
                      {r.connected}/{r.players}
                    </span>
                    <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/[0.06]">
                      <span className="block h-full rounded-full bg-action" style={{ width: `${fill}%` }} />
                    </span>
                    {r.bots > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-mono text-xs text-info" title={`${r.bots} bots`}>
                        <Bot className="size-3.5" />
                        {r.bots}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-5 py-3 text-right font-mono text-xs text-muted">{ago(r.lastEventAt ?? new Date(r.updatedAt).getTime())}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ----------------------------------------------------------- parties page */

export function PartiesPage() {
  const { liveRooms, updatedAt } = useAdmin();
  const [scope, setScope] = useState<"live" | "recent">("live");
  const [recent, setRecent] = useState<RoomRow[] | null>(null);

  useEffect(() => {
    if (scope !== "recent") return;
    let alive = true;
    const load = () =>
      api<{ rooms: RoomRow[] }>("/api/admin/live?scope=recent")
        .then((r) => alive && setRecent(r.rooms))
        .catch(() => undefined);
    void load();
    const t = setInterval(load, 10_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [scope]);

  const rooms = scope === "live" ? liveRooms : (recent ?? []);
  const loaded = scope === "live" ? updatedAt !== null : recent !== null;
  return (
    <>
      <PageHeader title="Parties" subtitle="Every lobby and running game. Click a party to inspect players, phase and the event stream." />
      <Card>
        <CardHeader
          icon={<Gamepad2 className="size-4 text-accent" />}
          title={scope === "live" ? "Live parties" : "Recent rooms"}
          subtitle={scope === "live" ? "Lobbies and games in progress, refreshed every 5 seconds." : "The 30 most recently active rooms."}
          actions={
            <Segmented
              label="Room filter"
              value={scope}
              onChange={setScope}
              options={[
                { id: "live", label: "Live" },
                { id: "recent", label: "Recent" },
              ]}
            />
          }
        />
        <div className="mt-4">
          <RoomsTable
            rooms={rooms}
            loaded={loaded}
            empty={
              <EmptyState icon={<Radio className="size-5" />} title={scope === "live" ? "No parties running" : "No rooms yet"}>
                Start a playtest or create a party and drop some bots in from the Bot Lab.
              </EmptyState>
            }
          />
        </div>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------ room drawer */

export function RoomDrawer({ roomId, onClose, onChanged }: { roomId: string; onClose: () => void; onChanged: () => void }) {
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
        className="flex h-full w-full max-w-xl animate-[pt-slide-in_0.22s_cubic-bezier(0.2,0.9,0.3,1)] flex-col overflow-y-auto border-l border-white/10 bg-bg outline-none"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/[0.07] bg-bg/95 p-4 backdrop-blur">
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">Party inspector</p>
            <h2 className="truncate font-display text-2xl font-bold">{d?.room.name ?? "Loading…"}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close inspector" className="grid size-10 place-items-center rounded-xl border border-white/10 text-muted hover:text-fg">
            <X className="size-5" />
          </button>
        </div>
        {err && <p className="m-4 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{err}</p>}
        {!d ? (
          <div className="grid flex-1 place-items-center">
            <Loader2 className="size-8 animate-spin text-muted" />
          </div>
        ) : (
          <div className="space-y-5 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[d.room.status] ?? "muted"}>{d.room.status}</Badge>
              <Badge>
                code <span className="font-mono text-reward">{d.room.code}</span>
              </Badge>
              {d.room.locked && <Badge tone="coral">locked</Badge>}
              {d.party && <Badge>v{d.party.version}</Badge>}
            </div>

            {d.party && (
              <Card className="p-4" style={{ borderColor: d.party.game ? gameAccent(d.party.game.type) : undefined }}>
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
              </Card>
            )}

            <section>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
                Players ({d.members.filter((m) => m.status === "active").length}/{d.room.maxPlayers})
              </h3>
              <ul className="space-y-2">
                {d.members.map((m) => (
                  <li key={m.id} className={cn("flex items-center gap-3 rounded-xl border border-white/[0.06] bg-surface/70 p-2.5", m.status !== "active" && "opacity-50")}>
                    <PlayerAvatar avatar={m.avatar} name={m.nickname} size={36} connected={m.status === "active" ? m.connected : undefined} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{m.nickname}</span>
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
              <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">Event stream</h3>
              <ol className="max-h-80 overflow-y-auto rounded-xl border border-white/[0.06] bg-black/30 p-3 font-mono text-xs">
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
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                <Led on />
                Admins see the same public projection as players. Anonymous authors, ballots and secret roles are never shown.
              </p>
            </section>

            <div className="flex flex-wrap gap-2 border-t border-white/[0.07] pt-4">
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
