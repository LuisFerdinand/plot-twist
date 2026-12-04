import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { channels } from "@/lib/realtime/events";
import { findMembership, getIdentity } from "./actor";
import { errors } from "./http";
import { verifyDisplayToken } from "./rooms";

const uuid = z.string().uuid();

/** Decides which channels the caller may read. Clients can never write events. */
export async function resolveChannelAccess(url: URL) {
  const roomId = url.searchParams.get("roomId") ?? "";
  if (!uuid.safeParse(roomId).success) throw errors.notFound("Party not found.");
  const displayToken = url.searchParams.get("display");
  if (displayToken) {
    if (!(await verifyDisplayToken(roomId, displayToken))) throw errors.forbidden();
    return { roomId, memberId: null, channels: [channels.room(roomId)] };
  }
  const member = await findMembership(roomId, await getIdentity());
  if (!member || member.status !== "active") throw errors.forbidden("You're not in this party.");
  // The poll itself is the presence heartbeat (refreshed at most every 10s).
  if (Date.now() - member.lastSeenAt.getTime() > 10_000) {
    await db().update(schema.roomMembers).set({ lastSeenAt: new Date() }).where(eq(schema.roomMembers.id, member.id));
  }
  const list = [channels.room(roomId), channels.player(roomId, member.id)];
  if (member.role === "host") list.push(channels.host(roomId));
  return { roomId, memberId: member.id, channels: list };
}
