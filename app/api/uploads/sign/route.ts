import { features } from "@/lib/env";
import { requireUser } from "@/lib/server/actor";
import { signedUploadParams } from "@/lib/server/cloudinary";
import { assertSameOrigin, errors, handler, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";

export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  if (!features.cloudinary) throw errors.notFound("Photo uploads aren't configured on this server.");
  await rateLimit("upload", user.id);
  return json(signedUploadParams(user.id));
});
