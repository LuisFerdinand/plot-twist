import { requireMember } from "@/lib/server/actor";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";
import { roomIdParam } from "@/lib/server/params";
import { rateLimit } from "@/lib/server/rate-limit";
import { lobbyCommand, lobbyCommandSchema } from "@/lib/server/rooms";

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/rooms/[roomId]/lobby">) => {
  assertSameOrigin(req);
  const roomId = await roomIdParam(ctx);
  const { member } = await requireMember(roomId);
  await rateLimit("action", member.id);
  const cmd = await parseJson(req, lobbyCommandSchema);
  await lobbyCommand(roomId, member, cmd);
  return json({ ok: true });
});
