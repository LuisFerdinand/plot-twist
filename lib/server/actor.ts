import "server-only";
import { and, eq, or, type SQL } from "drizzle-orm";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { errors } from "./http";
import { getGuestSession } from "./guest";

export type Member = typeof schema.roomMembers.$inferSelect;

export interface Identity {
  userId: string | null;
  guestSessionId: string | null;
  user: { id: string; name: string; email: string; avatar: string | null; image: string | null } | null;
}

export async function getUser() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user as typeof session.user & { avatar?: string | null };
  return { id: u.id, name: u.name, email: u.email, avatar: u.avatar ?? null, image: u.image ?? null };
}

export async function requireUser() {
  const user = await getUser();
  if (!user) throw errors.unauthorized();
  return user;
}

/** Resolves who is making the request: a registered user and/or a guest session. */
export async function getIdentity(): Promise<Identity> {
  const [user, guest] = await Promise.all([getUser(), getGuestSession()]);
  return { user, userId: user?.id ?? null, guestSessionId: guest?.id ?? null };
}

export function identityFilter(identity: Identity): SQL | undefined {
  const parts: SQL[] = [];
  if (identity.userId) parts.push(eq(schema.roomMembers.userId, identity.userId));
  if (identity.guestSessionId) parts.push(eq(schema.roomMembers.guestSessionId, identity.guestSessionId));
  if (parts.length === 0) return undefined;
  return parts.length === 1 ? parts[0] : or(...parts);
}

/**
 * Loads the caller's ACTIVE membership in a room. Never trusts a
 * client-supplied player id — identity comes only from validated sessions.
 */
export async function findMembership(roomId: string, identity: Identity): Promise<Member | null> {
  const filter = identityFilter(identity);
  if (!filter) return null;
  const rows = await db()
    .select()
    .from(schema.roomMembers)
    .where(and(eq(schema.roomMembers.roomId, roomId), filter))
    .limit(2);
  // Prefer the registered-user membership if both exist.
  const member = rows.find((r) => r.userId && r.userId === identity.userId) ?? rows[0];
  return member ?? null;
}

export async function requireMember(roomId: string): Promise<{ member: Member; identity: Identity }> {
  const identity = await getIdentity();
  const member = await findMembership(roomId, identity);
  if (!member || member.status !== "active") throw errors.forbidden("You're not in this party.");
  // Any authenticated request counts as presence. Background tabs throttle
  // the heartbeat timer, so a player who is actively acting must never be
  // treated as disconnected (which would skip them in "everyone acted" checks).
  if (Date.now() - member.lastSeenAt.getTime() > 5_000) {
    const now = new Date();
    await db().update(schema.roomMembers).set({ lastSeenAt: now }).where(eq(schema.roomMembers.id, member.id));
    member.lastSeenAt = now;
  }
  return { member, identity };
}
