import { requireAdminApi, runHealthChecks } from "@/lib/server/admin";
import { handler, json } from "@/lib/server/http";

/** Live checks of every external service (results never include secret values). */
export const GET = handler(async () => {
  await requireAdminApi();
  return json({ checks: await runHealthChecks(), at: Date.now() });
});
