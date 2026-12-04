import { z } from "zod";
import { assertSameOrigin, clientIp, errors, handler, json, parseJson } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { lookupRoom } from "@/lib/server/rooms";

const schema = z.object({ code: z.string().max(12).optional(), inviteToken: z.string().max(100).optional() });

/** Rate-limited per IP to make room-code enumeration impractical. */
export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  await rateLimit("roomLookup", clientIp(req));
  const input = await parseJson(req, schema);
  const found = await lookupRoom(input);
  if (!found) throw errors.notFound("We couldn't find a live party with that code.");
  return json({ room: found.summary });
});
