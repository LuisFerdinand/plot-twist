import { z } from "zod";
import { channels } from "@/lib/realtime/events";
import { REACTIONS } from "@/lib/realtime/reactions";
import { requireMember } from "@/lib/server/actor";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";
import { publishEphemeral } from "@/lib/server/outbox";
import { roomIdParam } from "@/lib/server/params";
import { rateLimit } from "@/lib/server/rate-limit";

const schema = z.object({ reaction: z.enum(REACTIONS) });

/** Ephemeral, public reactions. Logged as a short-lived event (purged daily), not part of authoritative state. */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/rooms/[roomId]/react">) => {
  assertSameOrigin(req);
  const roomId = await roomIdParam(ctx);
  const { member } = await requireMember(roomId);
  await rateLimit("reaction", member.id);
  const { reaction } = await parseJson(req, schema);
  await publishEphemeral(roomId, channels.room(roomId), "REACTION", { reaction, playerId: member.id });
  return json({ ok: true });
});
