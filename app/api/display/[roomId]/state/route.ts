import { errors, handler, json } from "@/lib/server/http";
import { roomIdParam } from "@/lib/server/params";
import { verifyDisplayToken } from "@/lib/server/rooms";
import { getSnapshot } from "@/lib/server/snapshot";

/** Public display (TV) snapshot: public state only, never any private projection. */
export const GET = handler(async (req: Request, ctx: RouteContext<"/api/display/[roomId]/state">) => {
  const roomId = await roomIdParam(ctx);
  const token = new URL(req.url).searchParams.get("token") ?? "";
  if (!(await verifyDisplayToken(roomId, token))) throw errors.forbidden();
  const snap = await getSnapshot(roomId, null, { displayOnly: true });
  if (!snap.room.settings.publicDisplay) throw errors.forbidden("Public display is turned off for this party.");
  return json({ ...snap, me: null, private: null, host: null });
});
