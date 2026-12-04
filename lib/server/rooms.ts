import "server-only";
import { and, asc, count, eq, gt, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { avatarKeySchema } from "@/lib/avatar-schema";
import { defaultAvatar } from "@/lib/avatars";
import { db, schema } from "@/lib/db";
import { estimateMinutes } from "@/lib/engine/party";
import { roomSettingsSchema, SENSITIVE_CATEGORY_IDS, type RoomSettings } from "@/lib/engine/settings";
import { GAME_TYPES, type GameType } from "@/lib/engine/types";
import { getGameModule } from "@/lib/games/registry";
import { env } from "@/lib/env";
import { channels } from "@/lib/realtime/events";
import { getIdentity, type Identity, type Member } from "./actor";
import { decrypt, encrypt, normalizeRoomCode, randomToken, roomCode, sha256 } from "./crypto";
import { getOrCreateGuestSession } from "./guest";
import { AppError, errors } from "./http";
import { emitRoomEvent, PRESENCE_WINDOW_MS, reconcileRoom, type Room } from "./party-service";

export const ROOM_TTL_MS = 12 * 3600_000;
export const INVITE_TTL_MS = 24 * 3600_000;
export const HOST_GRACE_MS = 60_000;

const nicknameSchema = z
  .string()
  .trim()
  .min(2, "Nickname must be at least 2 characters")
  .max(20, "Nickname must be 20 characters or less")
  .regex(/^[\p{L}\p{N} ._'!-]+$/u, "Nickname has unsupported characters");

export const playlistInputSchema = z
  .array(
    z.object({
      gameType: z.enum(GAME_TYPES),
      rounds: z.number().int().min(1).max(30),
      config: z.record(z.string(), z.unknown()).optional(),
    }),
  )
  .min(1, "Pick at least one game")
  .max(12);

export const createRoomSchema = z.object({
  settings: roomSettingsSchema,
  playlist: playlistInputSchema,
});

export const joinRoomSchema = z
  .object({
    code: z.string().max(12).optional(),
    inviteToken: z.string().max(100).optional(),
    nickname: nicknameSchema,
    avatar: avatarKeySchema,
    excludedCategories: z.array(z.enum(SENSITIVE_CATEGORY_IDS)).max(10).default([]),
    acceptRules: z.literal(true, { message: "Please accept the party rules" }),
  })
  .refine((v) => v.code || v.inviteToken, { message: "Enter a room code" });

export const lobbyCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready"), ready: z.boolean() }),
  z.object({
    type: z.literal("profile"),
    nickname: nicknameSchema.optional(),
    avatar: avatarKeySchema.optional(),
    excludedCategories: z.array(z.enum(SENSITIVE_CATEGORY_IDS)).max(10).optional(),
  }),
  z.object({ type: z.literal("leave") }),
  z.object({ type: z.literal("kick"), memberId: z.string().uuid() }),
  z.object({ type: z.literal("transfer-host"), memberId: z.string().uuid() }),
  z.object({ type: z.literal("lock"), locked: z.boolean() }),
  z.object({ type: z.literal("settings"), settings: roomSettingsSchema }),
  z.object({ type: z.literal("playlist"), playlist: playlistInputSchema }),
  z.object({ type: z.literal("rotate-invite") }),
  z.object({ type: z.literal("close") }),
]);
export type LobbyCommand = z.infer<typeof lobbyCommandSchema>;

function normalizePlaylist(playlist: z.infer<typeof playlistInputSchema>, settings: RoomSettings) {
  return playlist.map((p, position) => {
    const gameModule = getGameModule(p.gameType);
    const rounds = Math.min(p.rounds, gameModule.meta.maxRounds);
    const parsed = gameModule.configSchema.safeParse({ ...(p.config ?? {}), rounds });
    const config = parsed.success ? parsed.data : gameModule.defaultConfig(rounds, settings);
    return { position, gameType: p.gameType, rounds, config, estimatedMinutes: estimateMinutes(p.gameType, rounds) };
  });
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

function isLive(room: Room) {
  return (room.status === "lobby" || room.status === "playing") && room.expiresAt.getTime() > Date.now();
}

/* -------------------------------------------------------------------------- */

export async function createRoom(user: { id: string; name: string; avatar: string | null }, input: z.infer<typeof createRoomSchema>) {
  const playlist = normalizePlaylist(input.playlist, input.settings);
  const settings = { ...input.settings };
  const joinToken = randomToken(24);
  const displayToken = randomToken(24);

  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await db().transaction(async (tx) => {
        const [room] = await tx
          .insert(schema.rooms)
          .values({
            code: roomCode(),
            name: settings.partyName,
            hostUserId: user.id,
            maxPlayers: settings.maxPlayers,
            settings,
            expiresAt: new Date(Date.now() + ROOM_TTL_MS),
          })
          .returning();
        await tx.insert(schema.playlistEntries).values(playlist.map((p) => ({ ...p, roomId: room.id })));
        const expiresAt = new Date(Date.now() + INVITE_TTL_MS);
        await tx.insert(schema.roomInvites).values([
          { roomId: room.id, purpose: "join", tokenHash: sha256(joinToken), tokenCiphertext: encrypt(joinToken), expiresAt },
          { roomId: room.id, purpose: "display", tokenHash: sha256(displayToken), tokenCiphertext: encrypt(displayToken), expiresAt },
        ]);
        await tx.insert(schema.roomMembers).values({
          roomId: room.id,
          userId: user.id,
          nickname: user.name.slice(0, 20) || "Host",
          avatar: user.avatar && avatarKeySchema.safeParse(user.avatar).success ? user.avatar : defaultAvatar(user.id),
          role: "host",
          rulesAcceptedAt: new Date(),
        });
        return { roomId: room.id, code: room.code };
      });
    } catch (err) {
      if (isUniqueViolation(err)) continue; // code collision: try another code
      throw err;
    }
  }
  throw new AppError("Couldn't create a room code. Please try again.", 503);
}

async function findInvite(token: string, purpose: "join" | "display") {
  const [invite] = await db()
    .select()
    .from(schema.roomInvites)
    .where(
      and(
        eq(schema.roomInvites.tokenHash, sha256(token)),
        eq(schema.roomInvites.purpose, purpose),
        isNull(schema.roomInvites.revokedAt),
        gt(schema.roomInvites.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return invite ?? null;
}

export async function findLiveRoomByCode(code: string): Promise<Room | null> {
  const normalized = normalizeRoomCode(code);
  if (normalized.length !== 6) return null;
  const [room] = await db()
    .select()
    .from(schema.rooms)
    .where(and(eq(schema.rooms.code, normalized), ne(schema.rooms.status, "closed")))
    .limit(1);
  return room && isLive(room) ? room : null;
}

export async function lookupRoom(input: { code?: string; inviteToken?: string }) {
  let room: Room | null = null;
  let viaInvite = false;
  if (input.inviteToken) {
    const invite = await findInvite(input.inviteToken, "join");
    if (invite) {
      const [r] = await db().select().from(schema.rooms).where(eq(schema.rooms.id, invite.roomId)).limit(1);
      room = r && isLive(r) ? r : null;
      viaInvite = Boolean(room);
    }
  }
  if (!room && input.code) room = await findLiveRoomByCode(input.code);
  if (!room) return null;
  const settings = roomSettingsSchema.parse(room.settings);
  const [{ value: players }] = await db()
    .select({ value: count() })
    .from(schema.roomMembers)
    .where(and(eq(schema.roomMembers.roomId, room.id), eq(schema.roomMembers.status, "active")));
  return {
    room,
    viaInvite,
    summary: {
      name: room.name,
      code: room.code,
      status: room.status,
      players,
      maxPlayers: room.maxPlayers,
      locked: room.locked,
      requiresInvite: settings.inviteOnly && !viaInvite,
      intensity: settings.intensity,
    },
  };
}

export async function joinRoom(input: z.infer<typeof joinRoomSchema>) {
  const found = await lookupRoom(input);
  if (!found) throw errors.notFound("We couldn't find a live party with that code.");
  const { room, summary } = found;
  if (summary.requiresInvite) throw errors.forbidden("This party is invite-only. Ask the host for the invite link.");

  let identity = await getIdentity();
  if (!identity.userId && !identity.guestSessionId) {
    const guest = await getOrCreateGuestSession();
    identity = { ...identity, guestSessionId: guest.id };
  }
  const d = db();
  const existing = await findExisting(room.id, identity);
  if (existing?.status === "kicked") throw errors.forbidden("You were removed from this party.");

  const profile = {
    nickname: input.nickname,
    avatar: input.avatar,
    excludedCategories: input.excludedCategories,
    rulesAcceptedAt: new Date(),
    lastSeenAt: new Date(),
  };

  if (existing?.status === "active") {
    await d.update(schema.roomMembers).set(profile).where(eq(schema.roomMembers.id, existing.id));
    await emitRoomEvent(room.id, "PLAYER_RECONNECTED");
    return { roomId: room.id, memberId: existing.id };
  }
  if (room.locked) throw errors.forbidden("The host has locked this party.");
  if (summary.players >= room.maxPlayers) throw errors.forbidden("This party is full.");

  let memberId: string;
  if (existing) {
    await d.update(schema.roomMembers).set({ ...profile, status: "active", ready: false }).where(eq(schema.roomMembers.id, existing.id));
    memberId = existing.id;
  } else {
    try {
      const [m] = await d
        .insert(schema.roomMembers)
        .values({ roomId: room.id, userId: identity.userId, guestSessionId: identity.userId ? null : identity.guestSessionId, ...profile })
        .returning({ id: schema.roomMembers.id });
      memberId = m.id;
    } catch (err) {
      // Concurrent double-submit: the unique index guarantees a single membership.
      if (!isUniqueViolation(err)) throw err;
      const again = await findExisting(room.id, identity);
      if (!again) throw err;
      memberId = again.id;
    }
  }
  await emitRoomEvent(room.id, "PLAYER_JOINED");
  if (room.status === "playing") await reconcileRoom(room.id);
  return { roomId: room.id, memberId };
}

async function findExisting(roomId: string, identity: Identity): Promise<Member | null> {
  const d = db();
  if (identity.userId) {
    const [m] = await d
      .select()
      .from(schema.roomMembers)
      .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.userId, identity.userId)))
      .limit(1);
    if (m) return m;
    return null;
  }
  if (identity.guestSessionId) {
    const [m] = await d
      .select()
      .from(schema.roomMembers)
      .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.guestSessionId, identity.guestSessionId)))
      .limit(1);
    return m ?? null;
  }
  return null;
}

export async function lobbyCommand(roomId: string, member: Member, cmd: LobbyCommand) {
  const d = db();
  const isHost = member.role === "host";
  const hostOnly = () => {
    if (!isHost) throw errors.forbidden("Only the host can do that.");
  };
  const [room] = await d.select().from(schema.rooms).where(eq(schema.rooms.id, roomId)).limit(1);
  if (!room) throw errors.notFound();

  switch (cmd.type) {
    case "ready":
      await d.update(schema.roomMembers).set({ ready: cmd.ready }).where(eq(schema.roomMembers.id, member.id));
      return emitRoomEvent(roomId, "PLAYER_READY");
    case "profile":
      await d
        .update(schema.roomMembers)
        .set({
          ...(cmd.nickname ? { nickname: cmd.nickname } : {}),
          ...(cmd.avatar ? { avatar: cmd.avatar } : {}),
          ...(cmd.excludedCategories ? { excludedCategories: cmd.excludedCategories } : {}),
        })
        .where(eq(schema.roomMembers.id, member.id));
      return emitRoomEvent(roomId, "ROOM_UPDATED");
    case "leave": {
      await d.update(schema.roomMembers).set({ status: "left", ready: false, role: "player" }).where(eq(schema.roomMembers.id, member.id));
      if (isHost) await migrateHost(roomId, member.id, true);
      return emitRoomEvent(roomId, "PLAYER_LEFT");
    }
    case "kick": {
      hostOnly();
      if (cmd.memberId === member.id) throw new AppError("You can't remove yourself.");
      const res = await d
        .update(schema.roomMembers)
        .set({ status: "kicked", ready: false, role: "player" })
        .where(and(eq(schema.roomMembers.id, cmd.memberId), eq(schema.roomMembers.roomId, roomId)))
        .returning({ id: schema.roomMembers.id });
      if (!res.length) throw errors.notFound("Player not found.");
      return emitRoomEvent(roomId, "PLAYER_LEFT", [{ channel: channels.player(roomId, cmd.memberId), name: "PRIVATE_UPDATED" }]);
    }
    case "transfer-host": {
      hostOnly();
      const [target] = await d
        .select()
        .from(schema.roomMembers)
        .where(and(eq(schema.roomMembers.id, cmd.memberId), eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.status, "active")))
        .limit(1);
      if (!target) throw errors.notFound("Player not found.");
      await d.transaction(async (tx) => {
        await tx.update(schema.roomMembers).set({ role: "player" }).where(eq(schema.roomMembers.id, member.id));
        await tx.update(schema.roomMembers).set({ role: "host" }).where(eq(schema.roomMembers.id, target.id));
      });
      return emitRoomEvent(roomId, "HOST_CHANGED");
    }
    case "lock":
      hostOnly();
      await d.update(schema.rooms).set({ locked: cmd.locked }).where(eq(schema.rooms.id, roomId));
      return emitRoomEvent(roomId, "ROOM_UPDATED");
    case "settings": {
      hostOnly();
      if (room.status !== "lobby") throw new AppError("Settings can only be changed in the lobby.");
      const [{ value: players }] = await d
        .select({ value: count() })
        .from(schema.roomMembers)
        .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.status, "active")));
      if (cmd.settings.maxPlayers < players) throw new AppError("Max players can't be below the current player count.");
      await d
        .update(schema.rooms)
        .set({ settings: cmd.settings, name: cmd.settings.partyName, maxPlayers: cmd.settings.maxPlayers })
        .where(eq(schema.rooms.id, roomId));
      return emitRoomEvent(roomId, "ROOM_UPDATED");
    }
    case "playlist": {
      hostOnly();
      if (room.status !== "lobby") throw new AppError("The playlist can only be edited in the lobby.");
      const entries = normalizePlaylist(cmd.playlist, roomSettingsSchema.parse(room.settings));
      await d.transaction(async (tx) => {
        await tx.delete(schema.playlistEntries).where(eq(schema.playlistEntries.roomId, roomId));
        await tx.insert(schema.playlistEntries).values(entries.map((e) => ({ ...e, roomId })));
      });
      return emitRoomEvent(roomId, "ROOM_UPDATED");
    }
    case "rotate-invite": {
      hostOnly();
      const token = randomToken(24);
      await d.transaction(async (tx) => {
        await tx
          .update(schema.roomInvites)
          .set({ revokedAt: new Date() })
          .where(and(eq(schema.roomInvites.roomId, roomId), eq(schema.roomInvites.purpose, "join"), isNull(schema.roomInvites.revokedAt)));
        await tx.insert(schema.roomInvites).values({
          roomId,
          purpose: "join",
          tokenHash: sha256(token),
          tokenCiphertext: encrypt(token),
          expiresAt: new Date(Date.now() + INVITE_TTL_MS),
        });
      });
      return emitRoomEvent(roomId, "ROOM_UPDATED");
    }
    case "close":
      hostOnly();
      await d.update(schema.rooms).set({ status: "closed" }).where(eq(schema.rooms.id, roomId));
      await d.update(schema.partySessions).set({ status: "abandoned" }).where(and(eq(schema.partySessions.roomId, roomId), eq(schema.partySessions.status, "active")));
      return emitRoomEvent(roomId, "ROOM_UPDATED");
  }
}

/**
 * Host migration: if the host has been gone longer than the grace period
 * (or left), hand host privileges to the longest-connected active player.
 */
export async function migrateHost(roomId: string, hostMemberId: string, force = false) {
  const d = db();
  const members = await d
    .select()
    .from(schema.roomMembers)
    .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.status, "active")))
    .orderBy(asc(schema.roomMembers.joinedAt));
  const now = Date.now();
  const host = members.find((m) => m.id === hostMemberId);
  if (!force && host && now - host.lastSeenAt.getTime() < HOST_GRACE_MS) return false;
  const candidates = members.filter((m) => m.id !== hostMemberId && now - m.lastSeenAt.getTime() < PRESENCE_WINDOW_MS);
  const next = candidates.find((m) => m.userId) ?? candidates[0];
  if (!next) return false;
  await d.transaction(async (tx) => {
    await tx.update(schema.roomMembers).set({ role: "player" }).where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.role, "host")));
    await tx.update(schema.roomMembers).set({ role: "host" }).where(eq(schema.roomMembers.id, next.id));
  });
  await emitRoomEvent(roomId, "HOST_CHANGED");
  return true;
}

export async function heartbeat(roomId: string, member: Member) {
  const d = db();
  const wasAway = Date.now() - member.lastSeenAt.getTime() > PRESENCE_WINDOW_MS;
  await d.update(schema.roomMembers).set({ lastSeenAt: new Date() }).where(eq(schema.roomMembers.id, member.id));
  if (wasAway) await emitRoomEvent(roomId, "PLAYER_RECONNECTED");
  // Opportunistic host check (grace period applies).
  if (member.role !== "host") {
    const [host] = await d
      .select({ id: schema.roomMembers.id, lastSeenAt: schema.roomMembers.lastSeenAt })
      .from(schema.roomMembers)
      .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.role, "host"), eq(schema.roomMembers.status, "active")))
      .limit(1);
    if (!host) await migrateHost(roomId, "", true);
    else if (Date.now() - host.lastSeenAt.getTime() > HOST_GRACE_MS) await migrateHost(roomId, host.id);
  }
}

export async function inviteLinks(roomId: string) {
  const rows = await db()
    .select()
    .from(schema.roomInvites)
    .where(and(eq(schema.roomInvites.roomId, roomId), isNull(schema.roomInvites.revokedAt), gt(schema.roomInvites.expiresAt, new Date())));
  const base = env().NEXT_PUBLIC_APP_URL;
  const join = rows.find((r) => r.purpose === "join");
  const display = rows.find((r) => r.purpose === "display");
  const joinToken = join ? decrypt(join.tokenCiphertext) : null;
  const displayToken = display ? decrypt(display.tokenCiphertext) : null;
  return {
    inviteUrl: joinToken ? `${base}/join/${encodeURIComponent(joinToken)}?invite=1` : null,
    displayUrl: displayToken ? `${base}/display/${roomId}?token=${encodeURIComponent(displayToken)}` : null,
  };
}

export async function verifyDisplayToken(roomId: string, token: string) {
  const invite = await findInvite(token, "display");
  return Boolean(invite && invite.roomId === roomId);
}

/** Retention: closes expired rooms and removes expired guest sessions and private submissions. */
export async function cleanupExpired() {
  const d = db();
  const now = new Date();
  const closed = await d
    .update(schema.rooms)
    .set({ status: "closed" })
    .where(and(lt(schema.rooms.expiresAt, now), inArray(schema.rooms.status, ["lobby", "playing", "completed"])))
    .returning({ id: schema.rooms.id });
  // Anonymous submissions/votes are deleted 7 days after a room closes; aggregate recaps remain.
  const old = new Date(Date.now() - 7 * 86_400_000);
  const oldRooms = await d.select({ id: schema.rooms.id }).from(schema.rooms).where(and(eq(schema.rooms.status, "closed"), lt(schema.rooms.expiresAt, old)));
  let purgedParties = 0;
  if (oldRooms.length) {
    const parties = await d.select({ id: schema.partySessions.id }).from(schema.partySessions).where(inArray(schema.partySessions.roomId, oldRooms.map((r) => r.id)));
    if (parties.length) {
      await d
        .update(schema.partySessions)
        .set({ state: sql`jsonb_set(${schema.partySessions.state}, '{game}', 'null'::jsonb)` })
        .where(inArray(schema.partySessions.id, parties.map((p) => p.id)));
      const games = await d.select({ id: schema.gameSessions.id }).from(schema.gameSessions).where(inArray(schema.gameSessions.partySessionId, parties.map((p) => p.id)));
      if (games.length) {
        const ids = games.map((g) => g.id);
        await d.delete(schema.gameSubmissions).where(inArray(schema.gameSubmissions.gameSessionId, ids));
        await d.delete(schema.votes).where(inArray(schema.votes.gameSessionId, ids));
        await d.delete(schema.secretRoles).where(inArray(schema.secretRoles.gameSessionId, ids));
      }
      purgedParties = parties.length;
    }
  }
  const guests = await d.delete(schema.guestSessions).where(lt(schema.guestSessions.expiresAt, now)).returning({ id: schema.guestSessions.id });
  await d.delete(schema.gameEventOutbox).where(lt(schema.gameEventOutbox.createdAt, new Date(Date.now() - 86_400_000)));
  return { closedRooms: closed.length, purgedParties, deletedGuests: guests.length };
}

export type { GameType };
