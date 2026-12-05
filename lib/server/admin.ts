import "server-only";
import { and, count, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { partyPublicView } from "@/lib/engine/party";
import { env } from "@/lib/env";
import { checkCloudinary, checkGoogle, checkSecrets, checkUpstash, type CheckResult } from "@/lib/health-checks";
import { getUser } from "./actor";
import { AppError, errors } from "./http";
import { buildContext, emitRoomEvent, loadRoomBundle, parsePartyState, PRESENCE_WINDOW_MS } from "./party-service";

/**
 * Admin console data. Admins see operational data only: the same public
 * projection players see, never anonymous authors, ballots, roles or missions.
 */
export async function getAdmin() {
  const user = await getUser();
  if (!user) return { user: null, isAdmin: false } as const;
  const [row] = await db().select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
  return { user, isAdmin: row?.role === "admin" } as const;
}

/** For admin route handlers: 404 for everyone else (the console's existence isn't advertised). */
export async function requireAdminApi() {
  const { user, isAdmin } = await getAdmin();
  if (!user || !isAdmin) throw errors.notFound();
  return user;
}

const LIVE = ["lobby", "playing"];

export async function getOverview() {
  const d = db();
  const now = Date.now();
  const presence = new Date(now - PRESENCE_WINDOW_MS);
  const hourAgo = new Date(now - 3600_000);
  const dayAgo = new Date(now - 86_400_000);
  const [[users], [newUsers], roomStatus, [online], [events], [eventsDay], [openReports], [parties], [size]] = await Promise.all([
    d.select({ n: count() }).from(schema.users),
    d.select({ n: count() }).from(schema.users).where(gt(schema.users.createdAt, new Date(now - 7 * 86_400_000))),
    d.select({ status: schema.rooms.status, n: count() }).from(schema.rooms).groupBy(schema.rooms.status),
    d
      .select({ n: count(), bots: sql<number>`count(*) filter (where ${schema.roomMembers.isBot})::int` })
      .from(schema.roomMembers)
      .where(and(eq(schema.roomMembers.status, "active"), gt(schema.roomMembers.lastSeenAt, presence))),
    d.select({ n: count() }).from(schema.gameEventOutbox).where(gt(schema.gameEventOutbox.createdAt, hourAgo)),
    d.select({ n: count() }).from(schema.gameEventOutbox).where(gt(schema.gameEventOutbox.createdAt, dayAgo)),
    d.select({ n: count() }).from(schema.reports).where(eq(schema.reports.status, "open")),
    d.select({ n: count() }).from(schema.partySessions).where(eq(schema.partySessions.status, "completed")),
    d.execute<{ bytes: string }>(sql`select pg_database_size(current_database())::text as bytes`).then((r) => r.rows),
  ]);
  const byStatus = Object.fromEntries(roomStatus.map((r) => [r.status, r.n]));
  return {
    at: now,
    users: users.n,
    newUsers7d: newUsers.n,
    rooms: { lobby: byStatus.lobby ?? 0, playing: byStatus.playing ?? 0, completed: byStatus.completed ?? 0, closed: byStatus.closed ?? 0 },
    onlinePlayers: online.n - (online.bots ?? 0),
    onlineBots: online.bots ?? 0,
    eventsLastHour: events.n,
    eventsLastDay: eventsDay.n,
    openReports: openReports.n,
    completedParties: parties.n,
    dbBytes: Number(size?.bytes ?? 0),
  };
}

export async function listRooms(scope: "live" | "recent") {
  const d = db();
  const presence = new Date(Date.now() - PRESENCE_WINDOW_MS);
  const rooms = await d
    .select({
      id: schema.rooms.id,
      code: schema.rooms.code,
      name: schema.rooms.name,
      status: schema.rooms.status,
      locked: schema.rooms.locked,
      createdAt: schema.rooms.createdAt,
      updatedAt: schema.rooms.updatedAt,
      expiresAt: schema.rooms.expiresAt,
      host: schema.users.name,
    })
    .from(schema.rooms)
    .leftJoin(schema.users, eq(schema.users.id, schema.rooms.hostUserId))
    .where(scope === "live" ? inArray(schema.rooms.status, LIVE) : undefined)
    .orderBy(desc(schema.rooms.updatedAt))
    .limit(scope === "live" ? 50 : 30);
  if (rooms.length === 0) return [];
  const ids = rooms.map((r) => r.id);
  const [members, parties, lastEvents] = await Promise.all([
    d
      .select({
        roomId: schema.roomMembers.roomId,
        players: sql<number>`count(*) filter (where ${schema.roomMembers.status} = 'active')::int`,
        connected: sql<number>`count(*) filter (where ${schema.roomMembers.status} = 'active' and ${schema.roomMembers.lastSeenAt} > ${presence})::int`,
        bots: sql<number>`count(*) filter (where ${schema.roomMembers.status} = 'active' and ${schema.roomMembers.isBot})::int`,
      })
      .from(schema.roomMembers)
      .where(inArray(schema.roomMembers.roomId, ids))
      .groupBy(schema.roomMembers.roomId),
    d
      .select({
        roomId: schema.partySessions.roomId,
        version: schema.partySessions.version,
        phase: sql<string | null>`${schema.partySessions.state}->>'phase'`,
        game: sql<string | null>`${schema.partySessions.state}->'game'->>'type'`,
      })
      .from(schema.partySessions)
      .where(and(inArray(schema.partySessions.roomId, ids), inArray(schema.partySessions.status, ["active", "completed"]))),
    d
      .select({ roomId: schema.gameEventOutbox.roomId, at: sql<string>`max(${schema.gameEventOutbox.createdAt})::text` })
      .from(schema.gameEventOutbox)
      .where(inArray(schema.gameEventOutbox.roomId, ids))
      .groupBy(schema.gameEventOutbox.roomId),
  ]);
  const m = new Map(members.map((x) => [x.roomId, x]));
  const p = new Map(parties.map((x) => [x.roomId, x]));
  const e = new Map(lastEvents.map((x) => [x.roomId, x.at]));
  return rooms.map((r) => ({
    ...r,
    players: m.get(r.id)?.players ?? 0,
    connected: m.get(r.id)?.connected ?? 0,
    bots: m.get(r.id)?.bots ?? 0,
    version: p.get(r.id)?.version ?? null,
    phase: p.get(r.id)?.phase ?? null,
    game: p.get(r.id)?.game ?? null,
    lastEventAt: e.get(r.id) ? new Date(e.get(r.id)!).getTime() : null,
  }));
}

export async function findRoomIdByCode(code: string) {
  const [room] = await db()
    .select({ id: schema.rooms.id })
    .from(schema.rooms)
    .where(and(eq(schema.rooms.code, code.trim().toUpperCase()), inArray(schema.rooms.status, LIVE)))
    .limit(1);
  if (!room) throw errors.notFound("No live party with that code.");
  return room.id;
}

export async function roomDetail(roomId: string) {
  const { room, members, party } = await loadRoomBundle(roomId);
  const now = Date.now();
  let view: ReturnType<typeof partyPublicView> | null = null;
  if (party) {
    const ctx = buildContext(room, members, now);
    view = partyPublicView(parsePartyState(party.state), ctx);
  }
  const events = await db()
    .select({ id: schema.gameEventOutbox.id, name: schema.gameEventOutbox.name, channel: schema.gameEventOutbox.channel, version: schema.gameEventOutbox.version, at: schema.gameEventOutbox.createdAt })
    .from(schema.gameEventOutbox)
    .where(eq(schema.gameEventOutbox.roomId, roomId))
    .orderBy(desc(schema.gameEventOutbox.createdAt))
    .limit(40);
  const scores = view?.scores as Record<string, number> | undefined;
  return {
    room: { id: room.id, code: room.code, name: room.name, status: room.status, locked: room.locked, maxPlayers: room.maxPlayers, createdAt: room.createdAt.getTime(), expiresAt: room.expiresAt.getTime() },
    members: members
      .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime())
      .map((mb) => ({
        id: mb.id,
        nickname: mb.nickname,
        avatar: mb.avatar,
        role: mb.role,
        status: mb.status,
        ready: mb.ready,
        bot: mb.isBot,
        guest: !mb.userId,
        connected: mb.status === "active" && now - mb.lastSeenAt.getTime() < PRESENCE_WINDOW_MS,
        lastSeenAt: mb.lastSeenAt.getTime(),
        score: scores?.[mb.id] ?? null,
      })),
    party: party
      ? {
          version: party.version,
          status: party.status,
          phase: view?.phase ?? null,
          paused: view?.paused ?? false,
          deadline: view?.deadline ?? null,
          game: view?.game ? { type: (view.game as { type: string }).type, phase: (view.game as { phase: string }).phase, round: (view.game as { round?: number }).round ?? null } : null,
          gameIndex: view?.index ?? null,
          totalGames: view?.playlist?.length ?? null,
        }
      : null,
    events: events.map((ev) => ({ ...ev, at: ev.at.getTime(), channel: ev.channel.split(":")[0] })),
  };
}

export async function closeRoom(roomId: string) {
  const [room] = await db().update(schema.rooms).set({ status: "closed", expiresAt: new Date() }).where(eq(schema.rooms.id, roomId)).returning({ id: schema.rooms.id });
  if (!room) throw errors.notFound();
  await db()
    .update(schema.partySessions)
    .set({ status: "abandoned" })
    .where(and(eq(schema.partySessions.roomId, roomId), eq(schema.partySessions.status, "active")));
  await emitRoomEvent(roomId, "ROOM_UPDATED");
}

export async function listUsers() {
  const rows = await db()
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      role: schema.users.role,
      createdAt: schema.users.createdAt,
      providers: sql<string[]>`coalesce(array_agg(distinct ${schema.authAccounts.providerId}) filter (where ${schema.authAccounts.providerId} is not null), '{}')`,
    })
    .from(schema.users)
    .leftJoin(schema.authAccounts, eq(schema.authAccounts.userId, schema.users.id))
    .groupBy(schema.users.id)
    .orderBy(desc(schema.users.createdAt))
    .limit(100);
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.getTime() }));
}

export async function listReports() {
  const rows = await db()
    .select({
      id: schema.reports.id,
      targetType: schema.reports.targetType,
      reason: schema.reports.reason,
      status: schema.reports.status,
      createdAt: schema.reports.createdAt,
      roomId: schema.reports.roomId,
      roomCode: schema.rooms.code,
      roomName: schema.rooms.name,
    })
    .from(schema.reports)
    .leftJoin(schema.rooms, eq(schema.rooms.id, schema.reports.roomId))
    .orderBy(desc(schema.reports.createdAt))
    .limit(100);
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.getTime() }));
}

export async function setReportStatus(id: string, status: "open" | "reviewed" | "dismissed") {
  const [row] = await db().update(schema.reports).set({ status }).where(eq(schema.reports.id, id)).returning({ id: schema.reports.id });
  if (!row) throw new AppError("Report not found.", 404, "not_found");
}

export async function runHealthChecks(): Promise<CheckResult[]> {
  const e = env();
  const cfg = {
    appUrl: e.NEXT_PUBLIC_APP_URL,
    upstashUrl: e.UPSTASH_REDIS_REST_URL,
    upstashToken: e.UPSTASH_REDIS_REST_TOKEN,
    cloudinaryCloud: e.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    cloudinaryKey: e.CLOUDINARY_API_KEY,
    cloudinarySecret: e.CLOUDINARY_API_SECRET,
    googleClientId: e.GOOGLE_CLIENT_ID,
    googleClientSecret: e.GOOGLE_CLIENT_SECRET,
    cronSecret: e.CRON_SECRET,
    authSecret: e.BETTER_AUTH_SECRET,
  };
  const dbCheck = async (): Promise<CheckResult> => {
    const t0 = performance.now();
    try {
      await db().execute(sql`select 1`);
      return { id: "db", label: "Neon Postgres", status: "ok", detail: "Query ok", ms: Math.round(performance.now() - t0) };
    } catch (err) {
      return { id: "db", label: "Neon Postgres", status: "error", detail: err instanceof Error ? err.message : "unreachable" };
    }
  };
  const results = await Promise.all([dbCheck(), checkUpstash(cfg), checkCloudinary(cfg), checkGoogle(cfg)]);
  return [...results, ...checkSecrets(cfg)];
}

/* ------------------------------------------------------------------ */
/* Dashboard metrics                                                    */
/* ------------------------------------------------------------------ */

export interface SeriesPoint {
  /** Bucket start, epoch ms (UTC). */
  t: number;
  v: number;
}

/** Fills empty buckets so charts get a continuous series. */
function fillBuckets(rows: { b: string; n: number }[], count: number, stepMs: number, end: number): SeriesPoint[] {
  const byT = new Map(rows.map((r) => [new Date(r.b).getTime(), Number(r.n)]));
  const last = Math.floor(end / stepMs) * stepMs;
  return Array.from({ length: count }, (_, i) => {
    const t = last - (count - 1 - i) * stepMs;
    return { t, v: byT.get(t) ?? 0 };
  });
}

/** Time series for the dashboard (all aggregate counts; no player content). */
export async function getMetrics() {
  const d = db();
  const now = Date.now();
  const HOUR = 3600_000;
  const DAY = 24 * HOUR;
  const since24h = new Date(now - 24 * HOUR);
  const since14d = new Date(Math.floor(now / DAY) * DAY - 13 * DAY);
  const since30d = new Date(now - 30 * DAY);
  const [events, started, completed, signups, games] = await Promise.all([
    d
      .select({ b: sql<string>`date_trunc('hour', ${schema.gameEventOutbox.createdAt} at time zone 'UTC')::text`, n: count() })
      .from(schema.gameEventOutbox)
      .where(gt(schema.gameEventOutbox.createdAt, since24h))
      .groupBy(sql`1`),
    d
      .select({ b: sql<string>`date_trunc('day', ${schema.partySessions.startedAt} at time zone 'UTC')::text`, n: count() })
      .from(schema.partySessions)
      .where(gt(schema.partySessions.startedAt, since14d))
      .groupBy(sql`1`),
    d
      .select({ b: sql<string>`date_trunc('day', ${schema.partySessions.completedAt} at time zone 'UTC')::text`, n: count() })
      .from(schema.partySessions)
      .where(and(eq(schema.partySessions.status, "completed"), gt(schema.partySessions.completedAt, since14d)))
      .groupBy(sql`1`),
    d
      .select({ b: sql<string>`date_trunc('day', ${schema.users.createdAt} at time zone 'UTC')::text`, n: count() })
      .from(schema.users)
      .where(gt(schema.users.createdAt, since14d))
      .groupBy(sql`1`),
    d
      .select({ game: schema.gameSessions.gameType, n: count() })
      .from(schema.gameSessions)
      .where(gt(schema.gameSessions.startedAt, since30d))
      .groupBy(schema.gameSessions.gameType),
  ]);
  // date_trunc(... at time zone 'UTC') yields a timestamp without zone: read it as UTC.
  const utc = (rows: { b: string; n: number }[]) => rows.map((r) => ({ b: `${r.b.replace(" ", "T")}Z`, n: r.n }));
  return {
    at: now,
    eventsByHour: fillBuckets(utc(events), 24, HOUR, now),
    partiesStartedByDay: fillBuckets(utc(started), 14, DAY, now),
    partiesCompletedByDay: fillBuckets(utc(completed), 14, DAY, now),
    signupsByDay: fillBuckets(utc(signups), 14, DAY, now),
    gamesPlayed30d: games.map((g) => ({ game: g.game, n: Number(g.n) })).sort((a, b) => b.n - a.n),
  };
}
