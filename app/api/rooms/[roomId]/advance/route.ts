import { requireMember } from "@/lib/server/actor";
import { assertSameOrigin, handler, json } from "@/lib/server/http";
import { roomIdParam } from "@/lib/server/params";
import { reconcileRoom } from "@/lib/server/party-service";

/**
 * Client-triggered, server-validated phase advancement. Any member may call it
 * when their local countdown hits zero; the server only advances if the stored
 * deadline has really passed, and version checks make it idempotent.
 */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/rooms/[roomId]/advance">) => {
  assertSameOrigin(req);
  const roomId = await roomIdParam(ctx);
  await requireMember(roomId);
  const version = await reconcileRoom(roomId);
  return json({ ok: true, version });
});
