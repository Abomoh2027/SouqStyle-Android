# Supabase backend — Souq Style

- Project ref: `cceszlvajepbwfqfzphj`
- Project URL: `https://cceszlvajepbwfqfzphj.supabase.co`
- Region: `ap-southeast-2`
- PostgreSQL major version: 17
- Edge Function: `anqah-api` — live deployment **version 37 (ACTIVE)**, source mirror synchronized 2026-12-16
- Applied migration history: **84 records**, verified against the live Supabase migration list on 2026-12-16

## Repository contents

- `functions/anqah-api/`: seven source files mirrored from the deployed function; keep the mirror synchronized with the live deployment.
- `migrations/applied-migrations.json`: catalog of the 84 applied migration versions and names. It is not a replayable migration chain.
- `migrations/20261216011345_fix_branch_inventory_adjustment_update_before_insert_v1.sql`: fixes branch inventory adjustments so existing rows are updated before inserts are attempted for negative deltas.
- The repository does not contain private customer rows, password hashes, sessions, orders or payment data. This is not a full disaster-recovery backup.

## Authentication and security

- Android and web clients use the public publishable key in `apikey` and the app's opaque session in `x-anqah-token`.
- The deployed Edge Function intentionally uses `verify_jwt = false`; route authorization and the custom session are checked inside the function.
- No service-role key, database URL or server secret is embedded in Android or GitHub.
- Platform and store permissions are checked server-side; button visibility is not treated as authorization.

## Current API / database integration

- API v35 adds transactional product plus per-size/per-color variant creation (up to 100 combinations).
- API v36 adds store-scoped stock adjustment through `public.adjust_workspace_inventory`, requiring `inventory.manage`. Movements and audit events are written by the existing database routine.
- API v37 adds read-only `inventoryReport=1` for a store. It requires `inventory.view` and returns catalog stock versus aggregate branch stock via `public.inventory_discrepancies`; it never changes inventory.
- The branch inventory movement trigger was corrected in migration 84. Existing rows are updated first, avoiding the previous negative-quantity CHECK/ON CONFLICT issue.
- Rollback QA passed for variant and general product stock +1/-1 adjustments, and rejected an overdraw without changing either catalog or branch balance.
- The database's current inventory discrepancy report found 9 pre-existing records across four stores at the last check; all showed branch totals greater than catalog stock. These were not auto-reconciled.

## Core business rules

- Platform commission: 1% after the store's one-month free trial.
- Free delivery threshold: 8,000 YER.
- Regional delivery rates remain store-configurable.
- Merchant approval starts the trial; customers do not create an active store without approval.

## Recovery warning

The migration manifest lists applied versions only. It is not a full migration SQL chain or a full database backup. Back up and restore-test the live schema and data separately in a private location before relying on disaster recovery.
