import { requireUser } from "@/lib/server/actor";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { createRoom, createRoomSchema } from "@/lib/server/rooms";

export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await rateLimit("createRoom", user.id);
  const input = await parseJson(req, createRoomSchema);
  const room = await createRoom(user, input);
  return json(room, { status: 201 });
});
