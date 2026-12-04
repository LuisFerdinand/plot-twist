import { env } from "@/lib/env";
import { safeEqual } from "@/lib/server/crypto";
import { errors, handler, json } from "@/lib/server/http";
import { cleanupExpired } from "@/lib/server/rooms";

/** Retention job (Vercel Cron). Requires `Authorization: Bearer $CRON_SECRET`. */
export const GET = handler(async (req: Request) => {
  const secret = env().CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) throw errors.unauthorized();
  return json(await cleanupExpired());
});
