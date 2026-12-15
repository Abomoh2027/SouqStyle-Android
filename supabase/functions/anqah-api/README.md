# anqah-api Edge Function

Source mirrored from the active Supabase deployment (version 23 at snapshot time).

Files: `index.ts`, `core.ts`, `db.ts`, `schema.ts`, `routes_public.ts`, `routes_orders.ts`, and `routes_admin.ts`.

The existing route layer handles its own session and permission checks. The deployed function has JWT gateway verification disabled (`verify_jwt = false`) to preserve its current custom-token API contract. Review authentication and authorization in the route handlers before exposing new routes.

The platform account-creation route requires an explicit password; the former hard-coded `demo1234` fallback was removed before this snapshot was taken.

Server environment variable names used by the source include `ANQAH_DB_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Their values are intentionally absent. Configure them as Supabase Function Secrets, never in source control or an Android client.
