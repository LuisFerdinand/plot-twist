import { config } from "dotenv";
config({ path: ".env.local" });
import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL!);
const rows = await sql`select table_schema, table_name from information_schema.tables where table_schema not in ('pg_catalog','information_schema') order by 1,2`;
console.log(rows.length ? rows : "no user tables");
const v = await sql`select version()`;
console.log(String(v[0].version).slice(0, 60));
