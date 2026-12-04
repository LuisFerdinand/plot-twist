import { getOverview, listRooms, requireAdminApi } from "@/lib/server/admin";
import { handler, json } from "@/lib/server/http";

/** Overview stats + room list for the admin console (polled every few seconds). */
export const GET = handler(async (req: Request) => {
  await requireAdminApi();
  const scope = new URL(req.url).searchParams.get("scope") === "recent" ? "recent" : "live";
  const [overview, rooms] = await Promise.all([getOverview(), listRooms(scope)]);
  return json({ overview, rooms });
});
