import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { bundledContentProvider, type ContentProvider } from "@/lib/content";
import { db, schema, type Tx } from "@/lib/db";
import { cryptoRng } from "@/lib/engine/rng";
import {
  createPartyState,
  partyAct,
  reconcileParty,
  syncPlayers,
  estimateMinutes,
  type PartyCommand,
  type PartyState,
} from "@/lib/engine/party";
import { DEFAULT_SCORING } from "@/lib/engine/scoring";
import { roomSettingsSchema, type RoomSettings } from "@/lib/engine/settings";
import type { Effect, EngineContext, EnginePlayer, GameType, Transition } from "@/lib/engine/types";
import { channels, type RealtimeEventName } from "@/lib/realtime/events";
import { contentProvider } from "./content";
import { AppError, errors } from "./http";
import { enqueueEvents, type OutboxEvent } from "./outbox";
import type { Member } from "./actor";

export const PRESENCE_WINDOW_MS = 45_000;

export type Room = typeof schema.rooms.$inferSelect;
export type PartySession = typeof schema.partySessions.$inferSelect;

class VersionConflict extends Error {}

export function parseSettings(room: Room): RoomSettings {
  return roomSettingsSchema.parse(room.settings);
}

export function parsePartyState(raw: unknown): PartyState {
  const s = raw as PartyState;
  if (!s || s.schemaVersion !== 1) throw new AppError("This party uses an unsupported state version.", 500, "state_version");
  return s;
}

export function enginePlayers(members: Member[], now: number): EnginePlayer[] {
  return members
    .filter((m) => m.status === "active")
    .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime())
    .map((m) => ({
      id: m.id,
      nickname: m.nickname,
      connected: now - m.lastSeenAt.getTime() < PRESENCE_WINDOW_MS,
      excludedCategories: m.excludedCategories,
    }));
}

/**
 * Engine context for a room. Pass `content` (from `contentProvider`) whenever
 * the engine may draw prompts; read-only projections can use the default.
 */
export function buildContext(room: Room, members: Member[], now = Date.now(), content?: ContentProvider): EngineContext {
  const settings = parseSettings(room);
  return {
    now,
    rng: cryptoRng(),
    players: enginePlayers(members, now),
    settings,
    scoring: DEFAULT_SCORING,
    content: content ?? bundledContentProvider(settings.language),
    newId: () => crypto.randomUUID(),
  };
}

export async function loadRoomBundle(roomId: string) {
  const d = db();
  const [room] = await d.select().from(schema.rooms).where(eq(schema.rooms.id, roomId)).limit(1);
  if (!room) throw errors.notFound("Party not found.");
  const [members, [party]] = await Promise.all([
    d.select().from(schema.roomMembers).where(eq(schema.roomMembers.roomId, roomId)),
    d
      .select()
      .from(schema.partySessions)
      .where(and(eq(schema.partySessions.roomId, roomId), inArray(schema.partySessions.status, ["active", "completed"])))
      .orderBy(sql`${schema.partySessions.startedAt} desc`)
      .limit(1),
  ]);
  return { room, members, party: party ?? null };
}

export type RoomBundle = Awaited<ReturnType<typeof loadRoomBundle>>;

/* ------------------------------------------------------------------------ */
/* Persistence of transitions                                                */
/* ------------------------------------------------------------------------ */

function toOutbox(roomId: string, effects: Effect[]): OutboxEvent[] {
  const events: OutboxEvent[] = [];
  const seen = new Set<string>();
  const privateIds = new Set<string>();
  for (const e of effects) {
    if (e.type === "event") {
      const key = `${e.name}:${JSON.stringify(e.data ?? {})}`;
      if (seen.has(key)) continue;
      seen.add(key);
      events.push({ channel: channels.room(roomId), name: e.name, data: e.data });
    } else if (e.type === "private") {
      for (const id of e.playerIds) privateIds.add(id);
    }
  }
  if (!events.some((e) => e.channel === channels.room(roomId))) {
    events.push({ channel: channels.room(roomId), name: "STATE_CHANGED" });
  }
  for (const id of privateIds) events.push({ channel: channels.player(roomId, id), name: "PRIVATE_UPDATED" });
  return events;
}

async function applyEffects(tx: Tx, party: PartySession, prev: PartyState, effects: Effect[]) {
  let gameSessionId = prev.gameSessionId;
  const scores: (typeof schema.scoreEvents.$inferInsert)[] = [];
  const submissions: (typeof schema.gameSubmissions.$inferInsert)[] = [];
  const votes: (typeof schema.votes.$inferInsert)[] = [];
  const participants: (typeof schema.roundParticipants.$inferInsert)[] = [];
  const roles: (typeof schema.secretRoles.$inferInsert)[] = [];
  const rounds: (typeof schema.gameRounds.$inferInsert)[] = [];
  const missions = new Map<string, typeof schema.missionAssignments.$inferInsert>();

  for (const e of effects) {
    switch (e.type) {
      case "game-started":
        gameSessionId = e.gameSessionId;
        await tx.insert(schema.gameSessions).values({
          id: e.gameSessionId,
          partySessionId: party.id,
          playlistEntryId: e.entryId,
          gameType: e.gameType,
        });
        await tx.update(schema.playlistEntries).set({ status: "active" }).where(eq(schema.playlistEntries.id, e.entryId));
        break;
      case "game-finished":
        await tx
          .update(schema.gameSessions)
          .set({ status: e.status, completedAt: new Date() })
          .where(eq(schema.gameSessions.id, e.gameSessionId));
        await tx.update(schema.playlistEntries).set({ status: e.status }).where(eq(schema.playlistEntries.id, e.entryId));
        break;
      case "score":
        scores.push({ partySessionId: party.id, memberId: e.playerId, points: e.points, reason: e.reason, idempotencyKey: e.key });
        break;
      case "submission":
        if (gameSessionId) submissions.push({ id: e.id, gameSessionId, authorMemberId: e.authorId, kind: e.kind, content: e.content, category: e.category });
        break;
      case "vote":
        if (gameSessionId) votes.push({ gameSessionId, roundNumber: e.round, ballot: e.ballot, voterMemberId: e.voterId, target: e.target });
        break;
      case "participant":
        if (gameSessionId) participants.push({ gameSessionId, roundNumber: e.round, memberId: e.playerId, role: e.role });
        break;
      case "role":
        if (gameSessionId) roles.push({ gameSessionId, roundNumber: e.round, memberId: e.playerId, role: e.role });
        break;
      case "round":
        if (gameSessionId) rounds.push({ gameSessionId, roundNumber: e.round, publicSummary: e.summary });
        break;
      case "mission":
        missions.set(e.assignmentId, {
          id: e.assignmentId,
          partySessionId: party.id,
          memberId: e.playerId,
          missionText: e.text,
          status: e.status,
          witnessMemberId: e.witnessId,
          shareInRecap: e.shareInRecap,
        });
        break;
      default:
        break;
    }
  }

  // Unique constraints make every write idempotent: replays are ignored, never double-counted.
  if (scores.length) await tx.insert(schema.scoreEvents).values(scores).onConflictDoNothing();
  if (submissions.length) await tx.insert(schema.gameSubmissions).values(submissions).onConflictDoNothing();
  if (votes.length) await tx.insert(schema.votes).values(votes).onConflictDoNothing();
  if (participants.length) await tx.insert(schema.roundParticipants).values(participants).onConflictDoNothing();
  if (roles.length) await tx.insert(schema.secretRoles).values(roles).onConflictDoNothing();
  if (rounds.length) await tx.insert(schema.gameRounds).values(rounds).onConflictDoNothing();
  for (const m of missions.values()) {
    await tx
      .insert(schema.missionAssignments)
      .values(m)
      .onConflictDoUpdate({
        target: schema.missionAssignments.id,
        set: { status: m.status, witnessMemberId: m.witnessMemberId, shareInRecap: m.shareInRecap, updatedAt: new Date() },
      });
  }
}

async function finalizeParty(tx: Tx, room: Room, party: PartySession, state: PartyState, members: Member[]) {
  await tx.update(schema.partySessions).set({ status: "completed", completedAt: new Date() }).where(eq(schema.partySessions.id, party.id));
  await tx.update(schema.rooms).set({ status: "completed" }).where(eq(schema.rooms.id, room.id));
  const awards = state.awards ?? [];
  if (awards.length) {
    await tx
      .insert(schema.partyAwards)
      .values(awards.map((a) => ({ partySessionId: party.id, memberId: a.playerId, awardKey: a.key })))
      .onConflictDoNothing();
  }
  // Non-sensitive aggregate statistics for registered players.
  const top = Math.max(0, ...Object.values(state.scores));
  const gamesPlayed = state.playlist.filter((p) => p.status === "completed").length;
  for (const m of members.filter((x) => x.userId && x.status === "active")) {
    const points = state.scores[m.id] ?? 0;
    const won = top > 0 && points === top ? 1 : 0;
    const awardCount = awards.filter((a) => a.playerId === m.id).length;
    const hosted = m.userId === room.hostUserId ? 1 : 0;
    await tx
      .insert(schema.playerStatistics)
      .values({ userId: m.userId!, partiesPlayed: 1, partiesHosted: hosted, gamesPlayed, totalPoints: points, partyWins: won, awardsEarned: awardCount })
      .onConflictDoUpdate({
        target: schema.playerStatistics.userId,
        set: {
          partiesPlayed: sql`${schema.playerStatistics.partiesPlayed} + 1`,
          partiesHosted: sql`${schema.playerStatistics.partiesHosted} + ${hosted}`,
          gamesPlayed: sql`${schema.playerStatistics.gamesPlayed} + ${gamesPlayed}`,
          totalPoints: sql`${schema.playerStatistics.totalPoints} + ${points}`,
          partyWins: sql`${schema.playerStatistics.partyWins} + ${won}`,
          awardsEarned: sql`${schema.playerStatistics.awardsEarned} + ${awardCount}`,
          updatedAt: new Date(),
        },
      });
  }
}

/**
 * Persists a transition with optimistic concurrency: the update only applies
 * if the stored version is still the one we computed from.
 */
async function persist(room: Room, party: PartySession, members: Member[], prev: PartyState, t: Transition<PartyState>) {
  const nextVersion = party.version + 1;
  await db().transaction(async (tx) => {
    const updated = await tx
      .update(schema.partySessions)
      .set({ state: t.state, version: nextVersion })
      .where(and(eq(schema.partySessions.id, party.id), eq(schema.partySessions.version, party.version)))
      .returning({ id: schema.partySessions.id });
    if (updated.length === 0) throw new VersionConflict();
    await applyEffects(tx, party, prev, t.effects);
    if (t.state.phase === "PARTY_COMPLETE" && prev.phase !== "PARTY_COMPLETE") await finalizeParty(tx, room, party, t.state, members);
    await enqueueEvents(tx, room.id, nextVersion, toOutbox(room.id, t.effects));
  });
  return nextVersion;
}

/**
 * Loads the latest state, applies `compute`, persists. Retries on version
 * conflicts (concurrent actions) by recomputing from fresh state.
 */
async function withParty<T>(
  roomId: string,
  compute: (ctx: EngineContext, state: PartyState, bundle: Awaited<ReturnType<typeof loadRoomBundle>>) => { transition: Transition<PartyState> | null; result: T },
): Promise<{ result: T | null; version: number | null; active: boolean; bundle: RoomBundle | null }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const bundle = await loadRoomBundle(roomId);
    if (!bundle.party || bundle.party.status !== "active") {
      return { result: null, version: bundle.party?.version ?? null, active: false, bundle };
    }
    const ctx = buildContext(bundle.room, bundle.members, Date.now(), await contentProvider(parseSettings(bundle.room).language));
    const state = parsePartyState(bundle.party.state);
    const { transition, result } = compute(ctx, state, bundle);
    // Nothing changed: hand the freshly loaded bundle back so callers can reuse it.
    if (!transition) return { result, version: bundle.party.version, active: true, bundle };
    try {
      const version = await persist(bundle.room, bundle.party, bundle.members, state, transition);
      return { result, version, active: true, bundle: null };
    } catch (err) {
      if (err instanceof VersionConflict) continue;
      throw err;
    }
  }
  throw errors.conflict("The party is busy — please try again.");
}

/* ------------------------------------------------------------------------ */
/* Public API                                                                */
/* ------------------------------------------------------------------------ */

/** Applies any overdue phase timeouts. Safe to call often; idempotent. */
export async function reconcileRoom(roomId: string) {
  return (await reconcileAndLoad(roomId)).version;
}

/**
 * Reconciles, then returns the current room bundle. When nothing was due (the
 * common case) the bundle loaded for reconciliation is reused, saving a second
 * round of room/member/party queries on every snapshot read.
 */
export async function reconcileAndLoad(roomId: string): Promise<{ version: number | null; bundle: RoomBundle; changed: boolean }> {
  const out = await withParty(roomId, (ctx, state) => {
    let t = reconcileParty(state, ctx);
    const synced = syncPlayers(t?.state ?? state, ctx);
    if (synced) t = { state: synced.state, effects: [...(t?.effects ?? []), ...synced.effects] };
    return { transition: t, result: null };
  });
  if (out.bundle) return { version: out.version, bundle: out.bundle, changed: false };
  return { version: out.version, bundle: await loadRoomBundle(roomId), changed: true };
}

export async function runPartyCommand(roomId: string, member: Member, cmd: PartyCommand) {
  const out = await withParty(roomId, (ctx, state) => {
    // Resolve overdue timeouts first so actions validate against the true phase.
    const due = reconcileParty(state, ctx);
    const base = due?.state ?? state;
    const r = partyAct(base, member.id, member.role === "host", cmd, ctx);
    if (!r.ok) throw new AppError(r.error);
    return { transition: { state: r.state, effects: [...(due?.effects ?? []), ...r.effects] }, result: true };
  });
  if (!out.active) throw new AppError("The party isn't running.");
  return out.version;
}

export async function startParty(roomId: string, member: Member) {
  if (member.role !== "host") throw errors.forbidden("Only the host can start the party.");
  const d = db();
  const bundle = await loadRoomBundle(roomId);
  if (bundle.room.status !== "lobby") throw new AppError("This party has already started.");
  const active = bundle.members.filter((m) => m.status === "active");
  if (active.length < 2) throw new AppError("You need at least 2 players to start.");
  const entries = await d.select().from(schema.playlistEntries).where(eq(schema.playlistEntries.roomId, roomId)).orderBy(asc(schema.playlistEntries.position));
  if (entries.length === 0) throw new AppError("Add at least one game to the playlist.");

  const ctx = buildContext(bundle.room, bundle.members, Date.now(), await contentProvider(parseSettings(bundle.room).language));
  const t = createPartyState(
    ctx,
    entries.map((e) => ({ entryId: e.id, gameType: e.gameType as GameType, rounds: e.rounds, config: e.config })),
  );
  await d.transaction(async (tx) => {
    const updated = await tx
      .update(schema.rooms)
      .set({ status: "playing", expiresAt: new Date(Date.now() + 24 * 3600_000) })
      .where(and(eq(schema.rooms.id, roomId), eq(schema.rooms.status, "lobby")))
      .returning({ id: schema.rooms.id });
    if (updated.length === 0) throw new AppError("This party has already started.");
    await tx.update(schema.playlistEntries).set({ status: "pending" }).where(eq(schema.playlistEntries.roomId, roomId));
    const [party] = await tx.insert(schema.partySessions).values({ roomId, state: t.state, version: 1 }).returning();
    await applyEffects(tx, party, t.state, t.effects);
    await enqueueEvents(tx, roomId, 1, toOutbox(roomId, t.effects));
  });
}

/** Lobby/room-level event (no party version). */
export async function emitRoomEvent(roomId: string, name: RealtimeEventName, extra: OutboxEvent[] = []) {
  await db().transaction((tx) => enqueueEvents(tx, roomId, 0, [{ channel: channels.room(roomId), name }, ...extra]));
}

export { estimateMinutes };
