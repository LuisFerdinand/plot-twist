import { requireMember } from "@/lib/server/actor";
import { handler, json } from "@/lib/server/http";
import { roomIdParam } from "@/lib/server/params";
import { getSnapshot } from "@/lib/server/snapshot";

/** The caller's authorised snapshot: public state + their own private projection. */
export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/rooms/[roomId]/state">) => {
  const roomId = await roomIdParam(ctx);
  const { member } = await requireMember(roomId);
  return json(await getSnapshot(roomId, member));
});
