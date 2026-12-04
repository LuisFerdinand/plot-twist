import "server-only";
import { and, eq } from "drizzle-orm";
import { BOT_AVATARS, BOT_NAMES, nextBotCommands } from "@/lib/bots/policy";
import { partyCommandSchema } from "@/lib/engine/party";
import { db, schema } from "@/lib/db";
import { randomToken, sha256 } from "./crypto";
import { AppError, errors } from "./http";
import { emitRoomEvent, loadRoomBundle, runPartyCommand } from "./party-service";
import { lobbyCommand } from "./rooms";
import { getSnapshot } from "./snapshot";

/**
 * Server-side test bots for the admin Bot Lab. Each bot is a real room member
 * backed by its own guest session (no cookie is ever issued for it). The admin
 * page drives them by calling `tickBots` on an interval, so they work on
 * serverless hosting without a background worker.
 */
export async function addBots(roomId: string, count: number) {
  const { room, members } = await loadRoomBundle(roomId);
  if (room.status === "closed" || room.status === "completed") throw new AppError("That party has ended.");
  const active = members.filter((m) => m.status === "active");
  const free = Math.max(0, room.maxPlayers - active.length);
  const n = Math.min(count, free);
  if (n === 0) throw new AppError("The party is full.");
  const taken = new Set(active.map((m) => m.nickname));
  const names = BOT_NAMES.filter((x) => !taken.has(`${x} (bot)`));
  const d = db();
  for (let i = 0; i < n; i++) {
    const [guest] = await d
      .insert(schema.guestSessions)
      .values({ tokenHash: sha256(randomToken(32)), expiresAt: new Date(Date.now() + 2 * 86_400_000) })
      .returning({ id: schema.guestSessions.id });
    await d.insert(schema.roomMembers).values({
      roomId,
      guestSessionId: guest.id,
      nickname: `${names[i % names.length] ?? `Bot${i + 1}`} (bot)`,
      avatar: BOT_AVATARS[(active.length + i) % BOT_AVATARS.length],
      isBot: true,
      excludedCategories: [],
      rulesAcceptedAt: new Date(),
    });
  }
  await emitRoomEvent(roomId, "PLAYER_JOINED");
  return { added: n };
}

export async function removeBots(roomId: string) {
  const removed = await db()
    .update(schema.roomMembers)
    .set({ status: "left", ready: false })
    .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.isBot, true), eq(schema.roomMembers.status, "active")))
    .returning({ id: schema.roomMembers.id });
  if (removed.length) await emitRoomEvent(roomId, "PLAYER_LEFT");
  return { removed: removed.length };
}

export interface BotTickLog {
  bot: string;
  did: string;
  ok: boolean;
}

/** One decision step for every bot in the room. */
export async function tickBots(roomId: string, eagerness = 0.7): Promise<{ log: BotTickLog[]; phase: string | null; bots: number }> {
  const bots = await db()
    .select()
    .from(schema.roomMembers)
    .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.isBot, true), eq(schema.roomMembers.status, "active")));
  const log: BotTickLog[] = [];
  let phase: string | null = null;
  for (const bot of bots) {
    // Reading the snapshot also refreshes presence and reconciles overdue timers.
    const snap = await getSnapshot(roomId, bot);
    phase = snap.party ? (snap.party.phase === "IN_GAME" && snap.party.game ? `${snap.party.game.type} · ${(snap.party.game as { phase: string }).phase}` : snap.party.phase) : snap.room.status;
    for (const cmd of nextBotCommands(snap, { name: bot.nickname.replace(" (bot)", ""), eagerness })) {
      if (cmd.kind === "advance") continue; // getSnapshot already reconciled
      const label = cmd.kind === "lobby" ? cmd.body.type : `${cmd.body.scope}:${cmd.body.action.type}`;
      try {
        if (cmd.kind === "lobby") await lobbyCommand(roomId, bot, cmd.body);
        else await runPartyCommand(roomId, bot, partyCommandSchema.parse(cmd.body));
        log.push({ bot: bot.nickname, did: label, ok: true });
      } catch (err) {
        log.push({ bot: bot.nickname, did: `${label} rejected: ${err instanceof AppError ? err.message : "error"}`, ok: false });
      }
    }
  }
  if (bots.length === 0) throw errors.notFound("No bots in this party. Add some first.");
  return { log, phase, bots: bots.length };
}
