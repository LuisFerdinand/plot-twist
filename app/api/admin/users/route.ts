import { listUsers, requireAdminApi } from "@/lib/server/admin";
import { handler, json } from "@/lib/server/http";

export const GET = handler(async () => {
  await requireAdminApi();
  return json({ users: await listUsers() });
});
