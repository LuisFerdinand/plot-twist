import { z } from "zod";
import { closeRoom, requireAdminApi, roomDetail } from "@/lib/server/admin";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";
import { roomIdParam } from "@/lib/server/params";

export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/admin/rooms/[roomId]">) => {
  await requireAdminApi();
  return json(await roomDetail(await roomIdParam(ctx)));
});

const body = z.object({ action: z.literal("close") });

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/admin/rooms/[roomId]">) => {
  assertSameOrigin(req);
  await requireAdminApi();
  const roomId = await roomIdParam(ctx);
  await parseJson(req, body);
  await closeRoom(roomId);
  return json({ ok: true });
});
