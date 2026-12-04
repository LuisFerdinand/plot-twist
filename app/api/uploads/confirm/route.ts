import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as tables } from "@/lib/db";
import { features } from "@/lib/env";
import { requireUser } from "@/lib/server/actor";
import { UPLOAD_RULES, verifyUploadResponse } from "@/lib/server/cloudinary";
import { AppError, assertSameOrigin, errors, handler, json, parseJson } from "@/lib/server/http";

const schema = z.object({
  publicId: z.string().max(200),
  version: z.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{40}$/),
  bytes: z.number().int().positive(),
  format: z.string().max(10),
});

/** Accepts an upload only if Cloudinary's signature verifies and it matches our restrictions. */
export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  if (!features.cloudinary) throw errors.notFound("Photo uploads aren't configured on this server.");
  const input = await parseJson(req, schema);
  if (!input.publicId.startsWith(`${UPLOAD_RULES.folder}/${user.id}-`)) throw errors.forbidden();
  if (!verifyUploadResponse(input.publicId, input.version, input.signature)) throw errors.forbidden("Upload could not be verified.");
  if (input.bytes > UPLOAD_RULES.maxBytes || !UPLOAD_RULES.allowedFormats.split(",").includes(input.format)) {
    throw new AppError("That file type or size isn't allowed.");
  }
  await db().update(tables.users).set({ avatar: `cld:${input.publicId}` }).where(eq(tables.users.id, user.id));
  return json({ ok: true, avatar: `cld:${input.publicId}` });
});
