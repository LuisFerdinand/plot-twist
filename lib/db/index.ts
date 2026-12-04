import "server-only";
import { Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type Database = NeonDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const globalForDb = globalThis as unknown as { __ptDb?: Database; __ptPool?: Pool };

/**
 * WebSocket-backed pool so we can run interactive transactions (the HTTP
 * driver cannot). One pool per server instance.
 */
export function db(): Database {
  if (!globalForDb.__ptDb) {
    globalForDb.__ptPool = new Pool({ connectionString: env().DATABASE_URL, max: 5 });
    globalForDb.__ptDb = drizzle({ client: globalForDb.__ptPool, schema });
  }
  return globalForDb.__ptDb;
}

export { schema };
