import { eq } from "drizzle-orm";
import { z } from "zod";
import { avatarKeySchema } from "@/lib/avatar-schema";
import { db, schema as tables } from "@/lib/db";
import { requireUser } from "@/lib/server/actor";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";

const schema = z.object({
  name: z.string().trim().min(2).max(20).optional(),
  avatar: avatarKeySchema.optional(),
});

export const PATCH = handler(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  const input = await parseJson(req, schema);
  // Uploaded (cld:) avatars must go through the signed upload confirmation flow.
  if (input.avatar?.startsWith("cld:")) {
    return json({ error: "Use the upload flow for photos." }, { status: 400 });
  }
  await db()
    .update(tables.users)
    .set({ ...(input.name ? { name: input.name } : {}), ...(input.avatar ? { avatar: input.avatar } : {}) })
    .where(eq(tables.users.id, user.id));
  return json({ ok: true });
});
