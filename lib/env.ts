import "server-only";
import { z } from "zod";

/**
 * Server environment, validated lazily at the first boundary that needs it.
 * Optional integrations (Upstash, Cloudinary, Google, Sentry) may be
 * absent in local development; callers check `features` before using them.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  DATABASE_URL_UNPOOLED: z.string().url().optional(),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  BETTER_AUTH_URL: z.string().url().optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CRON_SECRET: z.string().min(16).optional(),
  SENTRY_DSN: z.string().optional(),
  /** Private URL segment for the admin console (see proxy.ts). Unset = /admin. */
  ADMIN_PATH: z
    .string()
    .transform((s) => s.trim().replace(/^\/+|\/+$/g, ""))
    .pipe(z.string().regex(/^[a-z0-9][a-z0-9-]{7,63}$/i, "ADMIN_PATH must be 8-64 letters, digits or dashes").refine((s) => s.toLowerCase() !== "admin", "ADMIN_PATH can't be 'admin'"))
    .optional(),
});

export type ServerEnv = z.infer<typeof schema>;

let cached: ServerEnv | undefined;

function blankToUndefined(source: NodeJS.ProcessEnv) {
  const out: Record<string, string | undefined> = {};
  for (const key of Object.keys(schema.shape)) {
    const v = source[key];
    out[key] = v === undefined || v.trim() === "" ? undefined : v;
  }
  return out;
}

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = schema.safeParse(blankToUndefined(process.env));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment — ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const features = {
  get upstash() {
    const e = env();
    return Boolean(e.UPSTASH_REDIS_REST_URL && e.UPSTASH_REDIS_REST_TOKEN);
  },
  get cloudinary() {
    const e = env();
    return Boolean(e.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME && e.CLOUDINARY_API_KEY && e.CLOUDINARY_API_SECRET);
  },
  get google() {
    const e = env();
    return Boolean(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET);
  },
};
