import postgres from "npm:postgres@3";
import { drizzle } from "npm:drizzle-orm@0.45.2/postgres-js";
import * as schema from "./schema.ts";

// The connection string is stored as a Supabase secret (ANQAH_DB_URL) and never hard-coded.
const databaseUrl = Deno.env.get("ANQAH_DB_URL") ?? "";
if (!databaseUrl) console.error("ANQAH_DB_URL secret is missing");

// Transaction pooler (port 6543) is recommended for Edge Functions: one connection per isolate.
const client = postgres(databaseUrl, {
  max: 1,
  prepare: false,
  idle_timeout: 20,
  connect_timeout: 15,
  ssl: "require",
});

export const db = drizzle(client, { schema });
