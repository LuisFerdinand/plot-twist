import "server-only";
import { z } from "zod";
import { errors } from "./http";

const uuid = z.string().uuid();

export async function roomIdParam(ctx: { params: Promise<{ roomId: string }> }): Promise<string> {
  const { roomId } = await ctx.params;
  if (!uuid.safeParse(roomId).success) throw errors.notFound("Party not found.");
  return roomId;
}
