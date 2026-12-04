import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { defaultRoomSettings } from "@/lib/engine/settings";
import { GAME_TYPES } from "@/lib/engine/types";
import { GAME_META } from "@/lib/games/meta";
import { addBots } from "./bots";
import { errors } from "./http";
import { startParty } from "./party-service";
import { createRoom } from "./rooms";

export const playtestSchema = z.object({
  gameType: z.enum(GAME_TYPES),
  rounds: z.number().int().min(1).max(30),
  bots: z.number().int().min(1).max(8),
  /** Skip the lobby and go straight to the game intro. Off = land in the lobby to tweak settings first. */
  start: z.boolean().default(true),
});

/**
 * Admin playtest: a one-game party hosted by the admin, filled with
 * server-side bots, so a single person can play any game end to end.
 * It is an ordinary room, so it exercises exactly the same rules as a real party.
 */
export async function createPlaytest(admin: { id: string; name: string; avatar: string | null }, input: z.infer<typeof playtestSchema>) {
  const settings = defaultRoomSettings(`Playtest · ${GAME_META[input.gameType].shortName}`);
  const { roomId, code } = await createRoom(admin, { settings, playlist: [{ gameType: input.gameType, rounds: input.rounds }] });
  const { added } = await addBots(roomId, input.bots);
  if (input.start) {
    const [host] = await db()
      .select()
      .from(schema.roomMembers)
      .where(and(eq(schema.roomMembers.roomId, roomId), eq(schema.roomMembers.role, "host")))
      .limit(1);
    if (!host) throw errors.notFound();
    await startParty(roomId, host);
  }
  return { roomId, code, bots: added };
}
