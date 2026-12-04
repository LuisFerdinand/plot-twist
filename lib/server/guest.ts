import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "@/lib/db";
import { env } from "@/lib/env";
import { randomToken, sha256 } from "./crypto";

export const GUEST_COOKIE = "pt_guest";
const GUEST_TTL_DAYS = 30;

/** Returns the current guest session (validated server-side), or null. */
export async function getGuestSession() {
  const token = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!token || token.length < 20) return null;
  const [row] = await db()
    .select({ id: schema.guestSessions.id })
    .from(schema.guestSessions)
    .where(and(eq(schema.guestSessions.tokenHash, sha256(token)), gt(schema.guestSessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

/** Creates a guest session and sets the httpOnly cookie. Only the token hash is stored. */
export async function createGuestSession() {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + GUEST_TTL_DAYS * 86_400_000);
  const [row] = await db()
    .insert(schema.guestSessions)
    .values({ tokenHash: sha256(token), expiresAt })
    .returning({ id: schema.guestSessions.id });
  (await cookies()).set(GUEST_COOKIE, token, {
    httpOnly: true,
    secure: env().NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return row;
}

export async function getOrCreateGuestSession() {
  return (await getGuestSession()) ?? (await createGuestSession());
}
