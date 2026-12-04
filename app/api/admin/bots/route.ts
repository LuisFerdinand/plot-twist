import { z } from "zod";
import { findRoomIdByCode, requireAdminApi } from "@/lib/server/admin";
import { addBots, removeBots, tickBots } from "@/lib/server/bots";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";

/** Bot Lab: add/remove server-side test bots and advance them one step. */
export const maxDuration = 30;

const target = z.union([z.object({ roomId: z.string().uuid() }), z.object({ code: z.string().trim().min(4).max(8) })]);
const body = z.intersection(
  target,
  z.discriminatedUnion("action", [
    z.object({ action: z.literal("add"), count: z.number().int().min(1).max(8) }),
    z.object({ action: z.literal("remove") }),
    z.object({ action: z.literal("tick"), eagerness: z.number().min(0.1).max(1).default(0.7) }),
  ]),
);

export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  await requireAdminApi();
  const input = await parseJson(req, body);
  const roomId = "roomId" in input ? input.roomId : await findRoomIdByCode(input.code);
  switch (input.action) {
    case "add":
      return json({ roomId, ...(await addBots(roomId, input.count)) });
    case "remove":
      return json({ roomId, ...(await removeBots(roomId)) });
    case "tick":
      return json({ roomId, ...(await tickBots(roomId, input.eagerness)) });
  }
});
