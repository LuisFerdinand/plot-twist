/**
 * Development seed: system content library, mission library, two dev users
 * and a sample lobby. Idempotent — safe to run repeatedly.
 *
 *   pnpm db:seed
 *
 * Dev accounts (local development only, never use in production):
 *   host@plottwist.test   / plottwist-dev
 *   friend@plottwist.test / plottwist-dev
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { Pool } from "@neondatabase/serverless";
import { hashPassword } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { randomBytes, createHash, createCipheriv } from "node:crypto";
import * as schema from "../lib/db/schema";
import { systemLibraryRows, systemMissionRows } from "../lib/content/index";

if (process.env.NODE_ENV === "production") {
  console.error("Refusing to seed in production.");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle({ client: pool, schema });

/**
 * Upserts the bundled library in every language. On re-seed, languages a row
 * is missing are added, but text an admin already edited is kept
 * (`seed || existing`: the existing row's keys win).
 */
async function seedContent() {
  const rows = systemLibraryRows();
  const missions = systemMissionRows();
  await db
    .insert(schema.contentLibrary)
    .values(rows)
    .onConflictDoUpdate({
      target: schema.contentLibrary.id,
      set: { translations: sql`excluded.translations || ${schema.contentLibrary.translations}` },
    });
  await db
    .insert(schema.secretMissions)
    .values(missions)
    .onConflictDoUpdate({
      target: schema.secretMissions.id,
      set: { translations: sql`excluded.translations || ${schema.secretMissions.translations}` },
    });
  console.log(`content_library: ${rows.length} system prompts, secret_missions: ${missions.length} (languages: en, id)`);
}

async function seedUser(id: string, name: string, email: string, avatar: string) {
  const [existing] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (existing) return existing.id;
  await db.insert(schema.users).values({ id, name, email, emailVerified: true, avatar });
  await db.insert(schema.authAccounts).values({
    id: `${id}-credential`,
    accountId: id,
    providerId: "credential",
    userId: id,
    password: await hashPassword("plottwist-dev"),
  });
  return id;
}

function encrypt(plain: string) {
  const key = createHash("sha256").update(`plot-twist:tokens:${process.env.BETTER_AUTH_SECRET}`).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url")).join(".");
}

async function seedSampleParty(hostId: string) {
  const [existing] = await db.select().from(schema.rooms).where(eq(schema.rooms.code, "DEVPTY")).limit(1);
  if (existing) return;
  const settings = {
    v: 1,
    partyName: "Dev Party",
    maxPlayers: 12,
    answerSeconds: 60,
    votingSeconds: 30,
    intensity: "fun",
    scoringEnabled: true,
    secretMissionOverlay: true,
    missionVerification: "peer",
    soundEffects: true,
    autoAdvance: true,
    inviteOnly: false,
    publicDisplay: true,
  };
  const [room] = await db
    .insert(schema.rooms)
    .values({ code: "DEVPTY", name: settings.partyName, hostUserId: hostId, maxPlayers: 12, settings, expiresAt: new Date(Date.now() + 7 * 86_400_000) })
    .returning();
  await db.insert(schema.playlistEntries).values([
    { roomId: room.id, position: 0, gameType: "truth-or-dare", rounds: 4, config: { rounds: 4, truthsPerPlayer: 1, daresPerPlayer: 1, selection: "balanced", variations: ["classic", "double", "everyone", "karma", "pick", "jury"] }, estimatedMinutes: 7 },
    { roomId: room.id, position: 1, gameType: "most-likely-to", rounds: 3, config: { rounds: 3, allowSelfVote: true }, estimatedMinutes: 3 },
    { roomId: room.id, position: 2, gameType: "impostor", rounds: 1, config: { rounds: 1, categoryHint: true }, estimatedMinutes: 4 },
  ]);
  for (const purpose of ["join", "display"]) {
    const token = randomBytes(24).toString("base64url");
    await db.insert(schema.roomInvites).values({
      roomId: room.id,
      purpose,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      tokenCiphertext: encrypt(token),
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    });
  }
  await db.insert(schema.roomMembers).values({ roomId: room.id, userId: hostId, nickname: "PixelRae", avatar: "char:chaos-host:laughing", role: "host", rulesAcceptedAt: new Date() });
  console.log("sample lobby: room code DEVPTY");
}

await seedContent();
const host = await seedUser("dev-host", "PixelRae", "host@plottwist.test", "char:chaos-host:cool");
await seedUser("dev-friend", "NovaKiri", "friend@plottwist.test", "char:secret-keeper:laughing");
await seedSampleParty(host);
await pool.end();
console.log("Seed complete.");
