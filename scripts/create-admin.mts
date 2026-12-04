/**
 * Creates (or promotes) an admin account. Idempotent.
 *
 *   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='…' pnpm admin:create
 *
 * - New email: creates the user with an email/password login and role=admin.
 * - Existing user (e.g. signed up with Google): promotes it to admin and
 *   sets/replaces its email/password login with ADMIN_PASSWORD.
 *
 * The password is read from the environment only. It is never written to a
 * file, logged or committed. Run it against the database your deployment uses
 * (the DATABASE_URL in .env.local, or pass DATABASE_URL inline for production).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { Pool } from "@neondatabase/serverless";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { randomUUID } from "node:crypto";
import * as schema from "../lib/db/schema";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? "";
const name = process.env.ADMIN_NAME?.trim() || "Admin";

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Set ADMIN_EMAIL to a valid email address.");
  process.exit(1);
}
if (password.length < 8) {
  console.error("Set ADMIN_PASSWORD (at least 8 characters).");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema });

try {
  let [user] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (!user) {
    const id = randomUUID().replace(/-/g, "");
    [user] = await db
      .insert(schema.users)
      .values({ id, name, email, emailVerified: true, avatar: "char:chaos-host:cool", role: "admin" })
      .returning();
    console.log(`Created admin user ${email}`);
  } else {
    await db.update(schema.users).set({ role: "admin" }).where(eq(schema.users.id, user.id));
    console.log(`Promoted existing user ${email} to admin`);
  }

  const hash = await hashPassword(password);
  const [credential] = await db
    .select({ id: schema.authAccounts.id })
    .from(schema.authAccounts)
    .where(and(eq(schema.authAccounts.userId, user.id), eq(schema.authAccounts.providerId, "credential")))
    .limit(1);
  if (credential) {
    await db.update(schema.authAccounts).set({ password: hash }).where(eq(schema.authAccounts.id, credential.id));
    console.log("Updated the email/password login.");
  } else {
    await db.insert(schema.authAccounts).values({ id: `${user.id}-credential`, accountId: user.id, providerId: "credential", userId: user.id, password: hash });
    console.log("Added an email/password login.");
  }
  console.log("Done. Sign in at /sign-in, then open /admin.");
} finally {
  await pool.end();
}
