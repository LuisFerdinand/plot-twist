import { requireMember } from "@/lib/server/actor";
import { assertSameOrigin, handler, json } from "@/lib/server/http";
import { roomIdParam } from "@/lib/server/params";
import { startParty } from "@/lib/server/party-service";

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/rooms/[roomId]/start">) => {
  assertSameOrigin(req);
  const roomId = await roomIdParam(ctx);
  const { member } = await requireMember(roomId);
  await startParty(roomId, member);
  return json({ ok: true });
});
