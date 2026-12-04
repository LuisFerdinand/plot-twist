/**
 * Checks every configured credential against its real service.
 *
 *   pnpm services:check
 *
 * Prints status only, never secret values.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { neon } from "@neondatabase/serverless";
import { checkCloudinary, checkGoogle, checkSecrets, checkUpstash, type CheckResult, type HealthConfig } from "../lib/health-checks";

const e = process.env;
const blank = (v?: string) => (v && v.trim() ? v.trim() : undefined);
const cfg: HealthConfig = {
  appUrl: blank(e.NEXT_PUBLIC_APP_URL) ?? "http://localhost:3000",
  databaseUrl: blank(e.DATABASE_URL),
  upstashUrl: blank(e.UPSTASH_REDIS_REST_URL),
  upstashToken: blank(e.UPSTASH_REDIS_REST_TOKEN),
  cloudinaryCloud: blank(e.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME),
  cloudinaryKey: blank(e.CLOUDINARY_API_KEY),
  cloudinarySecret: blank(e.CLOUDINARY_API_SECRET),
  googleClientId: blank(e.GOOGLE_CLIENT_ID),
  googleClientSecret: blank(e.GOOGLE_CLIENT_SECRET),
  cronSecret: blank(e.CRON_SECRET),
  authSecret: blank(e.BETTER_AUTH_SECRET),
};

async function checkDb(): Promise<CheckResult> {
  const base = { id: "db", label: "Neon Postgres" };
  if (!cfg.databaseUrl) return { ...base, status: "error", detail: "DATABASE_URL missing" };
  try {
    const sql = neon(cfg.databaseUrl);
    const t0 = performance.now();
    const [row] = await sql`select pg_size_pretty(pg_database_size(current_database())) as size, (select count(*) from users)::int as users`;
    return { ...base, status: "ok", detail: `Connected. Size ${row.size}, ${row.users} users`, ms: Math.round(performance.now() - t0) };
  } catch (err) {
    return { ...base, status: "error", detail: err instanceof Error ? err.message : "unreachable" };
  }
}

const results = [await checkDb(), await checkUpstash(cfg), await checkCloudinary(cfg), await checkGoogle(cfg), ...checkSecrets(cfg)];
const icon = { ok: "OK  ", warn: "WARN", error: "FAIL", off: "OFF " } as const;
for (const r of results) console.log(`${icon[r.status]}  ${r.label.padEnd(30)} ${r.detail}${r.ms !== undefined ? ` (${r.ms}ms)` : ""}`);
process.exit(results.some((r) => r.status === "error") ? 1 : 0);
