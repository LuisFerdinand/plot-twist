import { connection } from "next/server";

/** Server clock for client-side drift correction of phase deadlines. */
export async function GET() {
  await connection();
  return Response.json({ now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
