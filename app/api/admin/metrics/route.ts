import { getMetrics, requireAdminApi } from "@/lib/server/admin";
import { handler, json } from "@/lib/server/http";

/** Aggregate time series for the admin dashboard charts. */
export const GET = handler(async () => {
  await requireAdminApi();
  return json(await getMetrics());
});
