import { requireAdminApi } from "@/lib/server/admin";
import { assertSameOrigin, handler, json, parseJson } from "@/lib/server/http";
import { createPlaytest, playtestSchema } from "@/lib/server/playtest";

/** Admin Playtest: creates a one-game party with bots, hosted by the admin. */
export const maxDuration = 30;

export const POST = handler(async (req: Request) => {
  assertSameOrigin(req);
  const admin = await requireAdminApi();
  const input = await parseJson(req, playtestSchema);
  return json(await createPlaytest(admin, input), { status: 201 });
});
