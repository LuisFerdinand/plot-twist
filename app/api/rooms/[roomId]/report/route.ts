import { z } from "zod";
import { db, schema as tables } from "@/lib/db";
import { requireMember } from "@/lib/server/actor";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";
import { roomIdParam } from "@/lib/server/params";
import { rateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  targetType: z.enum(["card", "answer", "player"]),
  targetRef: z.string().min(1).max(300),
  reason: z.string().trim().min(3).max(300),
});

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/rooms/[roomId]/report">) => {
  assertSameOrigin(req);
  const roomId = await roomIdParam(ctx);
  const { member } = await requireMember(roomId);
  await rateLimit("report", member.id);
  const input = await parseJson(req, schema);
  await db().insert(tables.reports).values({ roomId, reporterMemberId: member.id, ...input });
  return json({ ok: true }, { status: 201 });
});
