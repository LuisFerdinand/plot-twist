import { connection } from "next/server";
import { features } from "@/lib/env";

/** Public feature flags so the client knows which optional integrations are live. */
export async function GET() {
  await connection();
  return Response.json(
    { realtime: "poll", cloudinary: features.cloudinary, google: features.google },
    { headers: { "Cache-Control": "no-store" } },
  );
}
