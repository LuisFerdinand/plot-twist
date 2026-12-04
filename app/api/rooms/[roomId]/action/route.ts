import { partyCommandSchema } from "@/lib/engine/party";
import { requireMember } from "@/lib/server/actor";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";
import { roomIdParam } from "@/lib/server/params";
import { runPartyCommand } from "@/lib/server/party-service";
import { rateLimit } from "@/lib/server/rate-limit";

/**
 * Authoritative action pipeline: authenticate -> membership -> permission ->
 * phase + action validation (engine) -> transactional update -> outbox -> publish.
 */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/rooms/[roomId]/action">) => {
  assertSameOrigin(req);
  const roomId = await roomIdParam(ctx);
  const { member } = await requireMember(roomId);
  await rateLimit("action", member.id);
  const cmd = await parseJson(req, partyCommandSchema);
  const version = await runPartyCommand(roomId, member, cmd);
  return json({ ok: true, version });
});
