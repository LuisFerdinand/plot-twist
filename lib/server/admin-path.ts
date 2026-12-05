import "server-only";
import { env } from "@/lib/env";

/**
 * Public base path of the admin console: `/<ADMIN_PATH>` when a private path
 * is configured (see proxy.ts), otherwise `/admin`. Only ever rendered for
 * signed-in admins.
 */
export function adminBasePath(): string {
  const p = env().ADMIN_PATH;
  return p ? `/${p}` : "/admin";
}
