import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { partyPrivateView, partyPublicView, type PartyPrivateView, type PartyPublicView } from "@/lib/engine/party";
import type { RoomSettings } from "@/lib/engine/settings";
import type { GameType } from "@/lib/engine/types";
import type { Member } from "./actor";
import { buildContext, parsePartyState, parseSettings, PRESENCE_WINDOW_MS, reconcileAndLoad } from "./party-service";
import { inviteLinks } from "./rooms";

/**
 * Explicit, allowlisted DTOs. Raw DB rows and raw party state are never
 * returned to clients — only these projections.
 */
export interface PublicPlayer {
  id: string;
  nickname: string;
  avatar: string;
  role: "host" | "player";
  ready: boolean;
  connected: boolean;
}

export interface PlaylistEntryDto {
  id: string;
  gameType: GameType;
  rounds: number;
  estimatedMinutes: number;
  status: string;
  config: Record<string, unknown>;
}

export interface RoomSnapshot {
  serverNow: number;
  version: number;
  room: { id: string; code: string; name: string; status: string; locked: boolean; maxPlayers: number; settings: RoomSettings };
  me: { id: string; nickname: string; avatar: string; role: "host" | "player"; ready: boolean; excludedCategories: string[] } | null;
  players: PublicPlayer[];
  playlist: PlaylistEntryDto[];
  host: { inviteUrl: string | null; displayUrl: string | null } | null;
  party: PartyPublicView | null;
  private: PartyPrivateView | null;
  partySessionId: string | null;
}

function publicPlayers(members: Member[], now: number): PublicPlayer[] {
  return members
    .filter((m) => m.status === "active")
    .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime())
    .map((m) => ({
      id: m.id,
      nickname: m.nickname,
      avatar: m.avatar,
      role: m.role === "host" ? "host" : "player",
      ready: m.ready,
      connected: now - m.lastSeenAt.getTime() < PRESENCE_WINDOW_MS,
    }));
}

async function playlistFor(roomId: string): Promise<PlaylistEntryDto[]> {
  const rows = await db().select().from(schema.playlistEntries).where(eq(schema.playlistEntries.roomId, roomId)).orderBy(asc(schema.playlistEntries.position));
  return rows.map((r) => ({
    id: r.id,
    gameType: r.gameType as GameType,
    rounds: r.rounds,
    estimatedMinutes: r.estimatedMinutes,
    status: r.status,
    config: (r.config ?? {}) as Record<string, unknown>,
  }));
}

export async function getSnapshot(roomId: string, viewer: Member | null, opts: { displayOnly?: boolean } = {}): Promise<RoomSnapshot> {
  if (viewer && Date.now() - viewer.lastSeenAt.getTime() > 10_000) {
    await db().update(schema.roomMembers).set({ lastSeenAt: new Date() }).where(eq(schema.roomMembers.id, viewer.id));
  }
  const [{ bundle, changed }, prefetched] = await Promise.all([reconcileAndLoad(roomId), playlistFor(roomId)]);
  // A due transition may have updated playlist statuses; re-read only then.
  const playlist = changed ? await playlistFor(roomId) : prefetched;
  const { room, members, party } = bundle;
  const now = Date.now();
  const me = viewer ? members.find((m) => m.id === viewer.id && m.status === "active") ?? null : null;
  const ctx = buildContext(room, members, now);
  const state = party ? parsePartyState(party.state) : null;
  const isHost = me?.role === "host";

  return {
    serverNow: now,
    version: party?.version ?? 0,
    room: {
      id: room.id,
      code: room.code,
      name: room.name,
      status: room.status,
      locked: room.locked,
      maxPlayers: room.maxPlayers,
      settings: parseSettings(room),
    },
    me: me
      ? {
          id: me.id,
          nickname: me.nickname,
          avatar: me.avatar,
          role: me.role === "host" ? "host" : "player",
          ready: me.ready,
          excludedCategories: me.excludedCategories,
        }
      : null,
    players: publicPlayers(members, now),
    playlist,
    host: isHost && !opts.displayOnly ? await inviteLinks(roomId) : null,
    party: state ? partyPublicView(state, ctx) : null,
    // Private projection is computed for the authenticated viewer only.
    private: state && me && !opts.displayOnly ? partyPrivateView(state, me.id, ctx) : null,
    partySessionId: party?.id ?? null,
  };
}

/* ------------------------------- recap ----------------------------------- */

export async function getRecap(partySessionId: string) {
  const d = db();
  const [party] = await d.select().from(schema.partySessions).where(eq(schema.partySessions.id, partySessionId)).limit(1);
  if (!party || party.status !== "completed") return null;
  const [room] = await d.select({ name: schema.rooms.name }).from(schema.rooms).where(eq(schema.rooms.id, party.roomId)).limit(1);
  const state = parsePartyState(party.state);
  const ids = Object.keys(state.scores);
  const memberRows = ids.length
    ? await d
        .select({ id: schema.roomMembers.id, nickname: schema.roomMembers.nickname, avatar: schema.roomMembers.avatar })
        .from(schema.roomMembers)
        .where(inArray(schema.roomMembers.id, ids))
    : [];
  const players = memberRows
    .map((m) => ({ ...m, score: state.scores[m.id] ?? 0 }))
    .sort((a, b) => b.score - a.score);
  return {
    partyName: room?.name ?? "Plot Twist party",
    completedAt: party.completedAt?.toISOString() ?? null,
    games: state.playlist.filter((p) => p.status === "completed").map((p) => p.gameType),
    players,
    awards: state.awards ?? [],
    missions: (state.missions ? Object.values(state.missions.assignments) : [])
      .filter((a) => a.shareInRecap && (a.status === "completed" || a.status === "verified"))
      .map((a) => ({ playerId: a.playerId, text: a.text })),
  };
}

/* ------------------------------ dashboard -------------------------------- */

export async function getDashboard(userId: string) {
  const d = db();
  const hosted = await d
    .select({ id: schema.rooms.id, name: schema.rooms.name, code: schema.rooms.code, status: schema.rooms.status, createdAt: schema.rooms.createdAt, expiresAt: schema.rooms.expiresAt })
    .from(schema.rooms)
    .where(eq(schema.rooms.hostUserId, userId))
    .orderBy(desc(schema.rooms.createdAt))
    .limit(20);
  const memberships = await d
    .select({ roomId: schema.roomMembers.roomId, memberId: schema.roomMembers.id, status: schema.roomMembers.status })
    .from(schema.roomMembers)
    .where(eq(schema.roomMembers.userId, userId));
  const activeRoomIds = memberships.filter((m) => m.status === "active").map((m) => m.roomId);
  const activeRooms = activeRoomIds.length
    ? await d
        .select({ id: schema.rooms.id, name: schema.rooms.name, code: schema.rooms.code, status: schema.rooms.status, expiresAt: schema.rooms.expiresAt })
        .from(schema.rooms)
        .where(and(inArray(schema.rooms.id, activeRoomIds), inArray(schema.rooms.status, ["lobby", "playing"])))
    : [];
  const history = memberships.length
    ? await d
        .select({ id: schema.partySessions.id, roomId: schema.partySessions.roomId, completedAt: schema.partySessions.completedAt, name: schema.rooms.name })
        .from(schema.partySessions)
        .innerJoin(schema.rooms, eq(schema.rooms.id, schema.partySessions.roomId))
        .where(and(inArray(schema.partySessions.roomId, memberships.map((m) => m.roomId)), eq(schema.partySessions.status, "completed")))
        .orderBy(desc(schema.partySessions.completedAt))
        .limit(20)
    : [];
  const [stats] = await d.select().from(schema.playerStatistics).where(eq(schema.playerStatistics.userId, userId)).limit(1);
  const now = Date.now();
  return {
    activeRooms: activeRooms.filter((r) => r.expiresAt.getTime() > now),
    hosted: hosted.map((h) => ({ ...h, live: (h.status === "lobby" || h.status === "playing") && h.expiresAt.getTime() > now })),
    history,
    stats: stats ?? null,
  };
}
