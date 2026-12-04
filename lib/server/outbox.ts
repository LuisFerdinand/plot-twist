import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/lib/db";
import type { RealtimeEventName, RealtimeMessage } from "@/lib/realtime/events";

/**
 * The outbox doubles as the realtime event log. Events are written in the same
 * transaction as the state change, so they become visible to pollers exactly
 * when the change commits: there is nothing to publish and nothing to retry.
 * No third-party realtime service (and no subscription) is needed.
 */
export interface OutboxEvent {
  channel: string;
  name: RealtimeEventName;
  data?: RealtimeMessage["data"];
}

/** Writes events in the same transaction as the state change (transactional outbox). */
export async function enqueueEvents(tx: Tx, roomId: string, version: number, events: OutboxEvent[]) {
  if (events.length === 0) return;
  const now = new Date();
  await tx
    .insert(schema.gameEventOutbox)
    .values(events.map((e) => ({ roomId, channel: e.channel, name: e.name, payload: e.data ?? {}, version, publishedAt: now })));
}

/** Records an ephemeral, non-authoritative event (e.g. a reaction). */
export async function publishEphemeral(roomId: string, channel: string, name: RealtimeEventName, data?: RealtimeMessage["data"]) {
  await db()
    .insert(schema.gameEventOutbox)
    .values({ roomId, channel, name, payload: data ?? {}, version: 0, publishedAt: new Date() });
}

/**
 * Cursor = event creation time in integer microseconds (Postgres precision),
 * so comparisons are exact. Commits can land slightly out of timestamp order,
 * so reads overlap the cursor by OVERLAP_US and clients de-duplicate by id.
 */
const OVERLAP_US = BigInt(3_000_000);
const createdUs = sql<string>`floor(extract(epoch from ${schema.gameEventOutbox.createdAt}) * 1000000)::bigint`;

export async function dbNowCursor(): Promise<string> {
  const rows = await db().execute<{ c: string }>(sql`select floor(extract(epoch from now()) * 1000000)::bigint::text as c`);
  return String(rows.rows[0]?.c ?? "0");
}

export interface PolledEvents {
  cursor: string;
  /** True when at least one event is strictly newer than the cursor that was asked for. */
  fresh: boolean;
  events: RealtimeMessage[];
}

export async function readEvents(roomId: string, channelList: string[], since: string): Promise<PolledEvents> {
  const sinceUs = BigInt(since);
  const from = sinceUs > OVERLAP_US ? sinceUs - OVERLAP_US : BigInt(0);
  const rows = await db()
    .select({
      id: schema.gameEventOutbox.id,
      name: schema.gameEventOutbox.name,
      version: schema.gameEventOutbox.version,
      payload: schema.gameEventOutbox.payload,
      createdAt: schema.gameEventOutbox.createdAt,
      us: sql<string>`${createdUs}::text`,
    })
    .from(schema.gameEventOutbox)
    .where(
      and(
        eq(schema.gameEventOutbox.roomId, roomId),
        inArray(schema.gameEventOutbox.channel, channelList),
        sql`${schema.gameEventOutbox.createdAt} >= to_timestamp(${from.toString()}::numeric / 1000000)`,
      ),
    )
    .orderBy(asc(schema.gameEventOutbox.createdAt))
    .limit(200);
  let max = sinceUs;
  let fresh = false;
  const events: RealtimeMessage[] = rows.map((r) => {
    const us = BigInt(r.us);
    if (us > sinceUs) fresh = true;
    if (us > max) max = us;
    return {
      id: r.id,
      name: r.name as RealtimeEventName,
      version: r.version,
      at: r.createdAt.getTime(),
      data: (r.payload as RealtimeMessage["data"]) ?? undefined,
    };
  });
  return { cursor: max.toString(), fresh, events };
}
