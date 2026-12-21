import postgres from "npm:postgres@3";
import { drizzle } from "npm:drizzle-orm@0.45.2/postgres-js";
import * as schema from "./schema.ts";

// Prefer Supabase's managed connection string. It is injected into every Edge
// Function and stays aligned with the project's current database credentials.
// Keep ANQAH_DB_URL only as a backwards-compatible fallback for local/legacy setups.
const databaseUrl =
  Deno.env.get("SUPABASE_DB_URL") ??
  Deno.env.get("ANQAH_DB_URL") ??
  "";

if (!databaseUrl) {
  console.error("Neither SUPABASE_DB_URL nor ANQAH_DB_URL is configured");
}

// Supabase_DB_URL uses the supported transaction-pooler connection for Edge Functions.
const client = postgres(databaseUrl, {
  max: 1,
  prepare: false,
  idle_timeout: 20,
  connect_timeout: 15,
  ssl: "require",
});

export const db = drizzle(client, { schema });
