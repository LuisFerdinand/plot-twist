import { assertSameOrigin, clientIp, handler, json, parseJson } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { joinRoom, joinRoomSchema } from "@/lib/server/rooms";

export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  await rateLimit("join", clientIp(req));
  const input = await parseJson(req, joinRoomSchema);
  const { roomId } = await joinRoom(input);
  return json({ roomId });
});
