import { requireMember } from "@/lib/server/actor";
import { assertSameOrigin, handler, json } from "@/lib/server/http";
import { roomIdParam } from "@/lib/server/params";
import { heartbeat } from "@/lib/server/rooms";

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/rooms/[roomId]/heartbeat">) => {
  assertSameOrigin(req);
  const roomId = await roomIdParam(ctx);
  const { member } = await requireMember(roomId);
  await heartbeat(roomId, member);
  return json({ ok: true, serverNow: Date.now() });
});
