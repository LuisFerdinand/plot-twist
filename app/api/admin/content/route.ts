import { requireAdminApi } from "@/lib/server/admin";
import { contentCommandSchema, listLibrary, runContentCommand } from "@/lib/server/admin-content";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";

export const GET = handler(async () => {
  await requireAdminApi();
  return json({ items: await listLibrary() });
});

export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  const admin = await requireAdminApi();
  const cmd = await parseJson(req, contentCommandSchema);
  return json({ ok: true, ...(await runContentCommand(cmd, admin.id)) });
});
