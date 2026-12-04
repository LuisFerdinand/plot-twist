import { z } from "zod";
import { listReports, requireAdminApi, setReportStatus } from "@/lib/server/admin";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";

export const GET = handler(async () => {
  await requireAdminApi();
  return json({ reports: await listReports() });
});

const body = z.object({ id: z.string().uuid(), status: z.enum(["open", "reviewed", "dismissed"]) });

export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  await requireAdminApi();
  const { id, status } = await parseJson(req, body);
  await setReportStatus(id, status);
  return json({ ok: true });
});
