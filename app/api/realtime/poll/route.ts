import { z } from "zod";
import { handler, json } from "@/lib/server/http";
import { dbNowCursor, readEvents } from "@/lib/server/outbox";
import { resolveChannelAccess } from "@/lib/server/realtime-access";

/**
 * Free realtime: long-polling over the event outbox.
 *
 * The client sends the last cursor it saw; the request is held open (checking
 * the outbox every CHECK_MS) until a newer event exists or WAIT_MS elapses.
 * Events are tiny public signals, so a poll costs one indexed query per check.
 * Works on Vercel serverless with no third-party realtime service.
 */
export const maxDuration = 30;

const WAIT_MS = 20_000;
const CHECK_MS = 700;
const cursorSchema = z.string().regex(/^\d{1,19}$/);

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), resolve()), { once: true });
  });

export const GET = handler(async (req: Request) => {
  const url = new URL(req.url);
  const access = await resolveChannelAccess(url);
  const since = cursorSchema.safeParse(url.searchParams.get("since") ?? "");
  // First poll: hand out a cursor at "now". The client loads its snapshot separately.
  if (!since.success || since.data === "0") return json({ cursor: await dbNowCursor(), events: [] });

  const wait = url.searchParams.get("wait") === "0" ? 0 : WAIT_MS;
  const deadline = Date.now() + wait;
  let result = await readEvents(access.roomId, access.channels, since.data);
  while (!result.fresh && Date.now() < deadline && !req.signal.aborted) {
    await sleep(CHECK_MS, req.signal);
    if (req.signal.aborted) break;
    result = await readEvents(access.roomId, access.channels, since.data);
  }
  return json({ cursor: result.cursor, events: result.events });
});
