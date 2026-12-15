# Supabase backend — Souq Style

- Project ref: `cceszlvajepbwfqfzphj`
- Project URL: `https://cceszlvajepbwfqfzphj.supabase.co`
- Region: `ap-southeast-2`
- PostgreSQL major version: 17
- Edge Function: `anqah-api` — deployed version 23 at snapshot time
- Public schema inventory: 48 tables; RLS enabled on all 48 tables at snapshot time
- Applied migration history: 62 records at snapshot time

## Repository contents

- `functions/anqah-api/`: source read back from the deployed Edge Function, including the fix requiring an explicit password when platform administrators create accounts.
- `types/database.types.ts`: generated TypeScript database schema types.
- `database-inventory.json`: table/column/RLS metadata, Storage bucket settings and extensions; no customer rows.
- `migrations/applied-migrations.json`: catalog of migration names and versions already applied to the live project.
- `config.toml`: project reference and the existing Edge Function gateway JWT setting.

## Live database and backup warning

The Supabase project is already live and contains application data. This GitHub repository does not contain user profiles, passwords/hashes, addresses, sessions, orders, product rows, payment proofs, notifications, audit events or other live application records. Do not export live user data to this public repository.

The migration manifest is **not** a schema dump: the migration listing API returned applied versions and names, not their SQL bodies. Therefore this repository is not a full disaster-recovery backup and cannot recreate the current database from an empty project. A secure schema/data backup must be made separately, stored privately, and tested before relying on it.

## Edge Function secrets and authentication

The Edge Function source consumes server-side environment variables including `ANQAH_DB_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Only variable names are documented here; secret values must remain in Supabase Function Secrets. Never put them in GitHub, Android resources or browser JavaScript.

The deployed function has `verify_jwt = false` to preserve the existing custom session-token API contract. This is a gateway setting, not proof that all routes are public-safe: route-level session, authorization and permission checks must remain in place and be reviewed when adding endpoints.

## Storage

The bucket inventory is in `database-inventory.json`. The `payment-proofs` bucket is private. Storage objects and payment evidence remain in Supabase Storage and are not mirrored here.

## Source-of-truth boundaries

The Floot project remains the source of truth for the storefront and web UI. The Android repository continues to package a Capacitor shell that loads the published web app. This repository now mirrors the live Supabase Edge Function and generated public database types, but the existing partial `floot-source-snapshot/` is not yet a complete export of every Floot page, component, helper, endpoint and style.
