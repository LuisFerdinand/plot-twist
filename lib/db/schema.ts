import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { ContentLanguage } from "../settings-meta";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ------------------------------------------------------------------ */
/* Better Auth tables (model names remapped in lib/auth.ts)           */
/* ------------------------------------------------------------------ */

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** Avatar key, see lib/avatars.ts (char:<id>:<expr> | dice:<seed> | cld:<publicId>) */
  avatar: text("avatar"),
  /** user | admin. Never client-writable (see lib/auth.ts); set by scripts/create-admin.mts. */
  role: text("role").notNull().default("user"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_sessions_user_idx").on(t.userId)],
);

export const authAccounts = pgTable(
  "auth_accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_accounts_user_idx").on(t.userId)],
);

export const authVerifications = pgTable(
  "auth_verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("auth_verifications_identifier_idx").on(t.identifier)],
);

/* ------------------------------------------------------------------ */
/* Guests                                                              */
/* ------------------------------------------------------------------ */

export const guestSessions = pgTable(
  "guest_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** SHA-256 of the random cookie token. The raw token never touches the DB. */
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("guest_sessions_expires_idx").on(t.expiresAt)],
);

/* ------------------------------------------------------------------ */
/* Rooms                                                               */
/* ------------------------------------------------------------------ */

export const rooms = pgTable(
  "rooms",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    hostUserId: text("host_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** lobby | playing | completed | closed */
    status: text("status").notNull().default("lobby"),
    locked: boolean("locked").notNull().default(false),
    maxPlayers: integer("max_players").notNull().default(12),
    /** Versioned, Zod-validated RoomSettings (lib/engine/settings.ts) */
    settings: jsonb("settings").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    // Codes are only unique among live rooms; expired rooms release their code.
    uniqueIndex("rooms_code_live_idx").on(t.code).where(sql`status <> 'closed'`),
    index("rooms_host_idx").on(t.hostUserId),
    index("rooms_expires_idx").on(t.expiresAt),
  ],
);

export const roomInvites = pgTable(
  "room_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    /** join | display */
    purpose: text("purpose").notNull().default("join"),
    tokenHash: text("token_hash").notNull().unique(),
    /** AES-GCM ciphertext so the host can re-display the link; the hash is used for lookup. */
    tokenCiphertext: text("token_ciphertext").notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("room_invites_room_idx").on(t.roomId)],
);

export const roomMembers = pgTable(
  "room_members",
  {
    /** The member id is the in-game player id. */
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    guestSessionId: uuid("guest_session_id").references(() => guestSessions.id, { onDelete: "set null" }),
    nickname: text("nickname").notNull(),
    avatar: text("avatar").notNull(),
    /** host | player */
    role: text("role").notNull().default("player"),
    /** active | left | kicked */
    status: text("status").notNull().default("active"),
    ready: boolean("ready").notNull().default(false),
    /** Server-driven test bot added from the admin Bot Lab. */
    isBot: boolean("is_bot").notNull().default(false),
    excludedCategories: text("excluded_categories").array().notNull().default(sql`'{}'::text[]`),
    rulesAcceptedAt: timestamp("rules_accepted_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("room_members_room_user_idx").on(t.roomId, t.userId),
    uniqueIndex("room_members_room_guest_idx").on(t.roomId, t.guestSessionId),
    index("room_members_room_idx").on(t.roomId),
  ],
);

/* ------------------------------------------------------------------ */
/* Party + games                                                       */
/* ------------------------------------------------------------------ */

export const partySessions = pgTable(
  "party_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    /** Authoritative, versioned PartyState document (lib/engine/types.ts). Never sent to clients raw. */
    state: jsonb("state").notNull(),
    /** Monotonic state version used for optimistic concurrency and client ordering. */
    version: integer("version").notNull().default(1),
    /** active | completed | abandoned */
    status: text("status").notNull().default("active"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("party_sessions_one_active_idx").on(t.roomId).where(sql`status = 'active'`),
    index("party_sessions_room_idx").on(t.roomId),
  ],
);

export const playlistEntries = pgTable(
  "playlist_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    gameType: text("game_type").notNull(),
    rounds: integer("rounds").notNull(),
    config: jsonb("config").notNull(),
    estimatedMinutes: integer("estimated_minutes").notNull(),
    /** pending | active | completed | skipped */
    status: text("status").notNull().default("pending"),
    createdAt: createdAt(),
  },
  (t) => [index("playlist_entries_room_idx").on(t.roomId, t.position)],
);

export const gameSessions = pgTable(
  "game_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partySessionId: uuid("party_session_id")
      .notNull()
      .references(() => partySessions.id, { onDelete: "cascade" }),
    playlistEntryId: uuid("playlist_entry_id").references(() => playlistEntries.id, { onDelete: "set null" }),
    gameType: text("game_type").notNull(),
    /** active | completed | skipped */
    status: text("status").notNull().default("active"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("game_sessions_party_idx").on(t.partySessionId)],
);

export const gameRounds = pgTable(
  "game_rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameSessionId: uuid("game_session_id")
      .notNull()
      .references(() => gameSessions.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    /** Public, privacy-safe round summary only. */
    publicSummary: jsonb("public_summary").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("game_rounds_unique_idx").on(t.gameSessionId, t.roundNumber)],
);

export const gameSubmissions = pgTable(
  "game_submissions",
  {
    id: text("id").primaryKey(),
    gameSessionId: uuid("game_session_id")
      .notNull()
      .references(() => gameSessions.id, { onDelete: "cascade" }),
    authorMemberId: uuid("author_member_id").references(() => roomMembers.id, { onDelete: "set null" }),
    /** truth | dare | fact | answer | clue */
    kind: text("kind").notNull(),
    content: text("content").notNull(),
    category: text("category"),
    createdAt: createdAt(),
  },
  (t) => [index("game_submissions_game_idx").on(t.gameSessionId)],
);

export const roundParticipants = pgTable(
  "round_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameSessionId: uuid("game_session_id")
      .notNull()
      .references(() => gameSessions.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => roomMembers.id, { onDelete: "cascade" }),
    /** selected | jury-pick */
    role: text("role").notNull(),
  },
  (t) => [uniqueIndex("round_participants_unique_idx").on(t.gameSessionId, t.roundNumber, t.memberId)],
);

export const votes = pgTable(
  "votes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameSessionId: uuid("game_session_id")
      .notNull()
      .references(() => gameSessions.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    /** Ballot type within a round, e.g. "vote", "guess", "jury", "eliminate" */
    ballot: text("ballot").notNull(),
    voterMemberId: uuid("voter_member_id")
      .notNull()
      .references(() => roomMembers.id, { onDelete: "cascade" }),
    target: text("target").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("votes_one_per_voter_idx").on(t.gameSessionId, t.roundNumber, t.ballot, t.voterMemberId)],
);

export const secretRoles = pgTable(
  "secret_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameSessionId: uuid("game_session_id")
      .notNull()
      .references(() => gameSessions.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => roomMembers.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
  },
  (t) => [uniqueIndex("secret_roles_unique_idx").on(t.gameSessionId, t.roundNumber, t.memberId)],
);

export const secretMissions = pgTable("secret_missions", {
  id: text("id").primaryKey(),
  /** Mission text per content language, e.g. { en: "...", id: "..." }. */
  translations: jsonb("translations").$type<Partial<Record<ContentLanguage, string>>>().notNull().default({}),
  category: text("category").notNull(),
  /** system | admin */
  source: text("source").notNull().default("system"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const missionAssignments = pgTable(
  "mission_assignments",
  {
    id: text("id").primaryKey(),
    partySessionId: uuid("party_session_id")
      .notNull()
      .references(() => partySessions.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => roomMembers.id, { onDelete: "cascade" }),
    missionText: text("mission_text").notNull(),
    /** pending | claimed | verified | rejected | completed | declined | replaced */
    status: text("status").notNull(),
    witnessMemberId: uuid("witness_member_id").references(() => roomMembers.id, { onDelete: "set null" }),
    shareInRecap: boolean("share_in_recap").notNull().default(false),
    updatedAt: updatedAt(),
  },
  (t) => [index("mission_assignments_party_idx").on(t.partySessionId)],
);

export const scoreEvents = pgTable(
  "score_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partySessionId: uuid("party_session_id")
      .notNull()
      .references(() => partySessions.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => roomMembers.id, { onDelete: "cascade" }),
    points: integer("points").notNull(),
    reason: text("reason").notNull(),
    /** Deterministic key: prevents the same award being recorded twice. */
    idempotencyKey: text("idempotency_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("score_events_idem_idx").on(t.partySessionId, t.idempotencyKey),
    index("score_events_member_idx").on(t.memberId),
  ],
);

export const playerStatistics = pgTable("player_statistics", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  partiesPlayed: integer("parties_played").notNull().default(0),
  partiesHosted: integer("parties_hosted").notNull().default(0),
  gamesPlayed: integer("games_played").notNull().default(0),
  totalPoints: integer("total_points").notNull().default(0),
  partyWins: integer("party_wins").notNull().default(0),
  awardsEarned: integer("awards_earned").notNull().default(0),
  updatedAt: updatedAt(),
});

export const partyAwards = pgTable(
  "party_awards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partySessionId: uuid("party_session_id")
      .notNull()
      .references(() => partySessions.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => roomMembers.id, { onDelete: "cascade" }),
    awardKey: text("award_key").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("party_awards_unique_idx").on(t.partySessionId, t.awardKey)],
);

export const contentLibrary = pgTable(
  "content_library",
  {
    id: text("id").primaryKey(),
    gameType: text("game_type").notNull(),
    /** truth | dare | statement | sentence | word */
    kind: text("kind").notNull(),
    /** Prompt text per content language, e.g. { en: "...", id: "..." }. */
    translations: jsonb("translations").$type<Partial<Record<ContentLanguage, string>>>().notNull().default({}),
    category: text("category").notNull(),
    /** casual | fun | spicy | chaos | deep */
    intensity: text("intensity").notNull(),
    /** system | admin | player */
    source: text("source").notNull().default("system"),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("content_library_lookup_idx").on(t.gameType, t.kind, t.intensity)],
);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    reporterMemberId: uuid("reporter_member_id").references(() => roomMembers.id, { onDelete: "set null" }),
    /** card | answer | player */
    targetType: text("target_type").notNull(),
    targetRef: text("target_ref").notNull(),
    reason: text("reason").notNull(),
    /** open | reviewed | dismissed */
    status: text("status").notNull().default("open"),
    createdAt: createdAt(),
  },
  (t) => [index("reports_room_idx").on(t.roomId)],
);

export const gameEventOutbox = pgTable(
  "game_event_outbox",
  {
    /** Unique event id; clients de-duplicate on it. */
    id: uuid("id").primaryKey().defaultRandom(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => rooms.id, { onDelete: "cascade" }),
    channel: text("channel").notNull(),
    name: text("name").notNull(),
    /** Public-safe payload only (never private game data). */
    payload: jsonb("payload").notNull(),
    version: integer("version").notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("outbox_pending_idx").on(t.createdAt).where(sql`published_at is null`),
    index("outbox_room_idx").on(t.roomId),
    // Long-poll realtime reads "events for this room since <cursor>".
    index("outbox_room_created_idx").on(t.roomId, t.createdAt),
  ],
);
