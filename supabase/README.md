# Supabase backend — Souq Style

- Project ref: `cceszlvajepbwfqfzphj`
- Project URL: `https://cceszlvajepbwfqfzphj.supabase.co`
- Region: `ap-southeast-2`
- PostgreSQL major version: 17
- Edge Function: `anqah-api` — deployed version 23 at snapshot time
- Public schema inventory: 48 tables; RLS enabled on all 48 tables at snapshot time
- Applied migration history: 80 records at snapshot time

## Repository contents

- `functions/anqah-api/`: source read back from the deployed Edge Function, including the fix requiring an explicit password when platform administrators create accounts.
- `types/database.types.ts`: generated TypeScript database schema types.
- `database-inventory.json`: table/column/RLS metadata, Storage bucket settings and extensions; no customer rows.
- `migrations/applied-migrations.json`: current catalog of migration names and versions already applied to the live project. The latest migration SQL is mirrored alongside it.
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


## Detailed schema snapshots added (2026-12-16)

The following files are also committed:

- `database-schema-catalog.json`: catalog of 50 public relations (48 base tables and 2 views), 461 base-table columns, 285 constraints, 194 indexes, 96 RLS policies, 59 triggers, 215 public/private routines and 2 views.
- `snapshots/public-tables-schema.sql`: public table, column, sequence, constraint and index DDL snapshot.
- `snapshots/public-security-views-triggers.sql`: RLS enablement, policy, view and trigger DDL snapshot.
- `routines/database-routines-001-100.sql`, `101-200.sql`, and `201-215.sql`: source text for all 215 functions read from the live PostgreSQL catalog.

The SQL files are documentation/reconstruction sources, not a ready-to-run migration chain. They may rely on Supabase-managed schemas/roles/extensions and on one another. Test on a separate empty Supabase project/branch and reconcile dependencies, grants, storage configuration and Auth settings before any restore. Never run these snapshots against the existing populated production database.


## Latest mirrored database migration (2026-12-16)

- `migrations/20261215212328_use_store_city_for_featured_stores.sql`: the featured-stores RPC now returns the city stored on the merchant workspace, instead of reading the city from the store owner's personal address record. It preserves the RPC result shape and its existing execution grants.


## Additional database migrations (2026-12-15/16)

- `migrations/20261215220328_index_stock_alerts_foreign_keys.sql`: adds indexes for `stock_alerts.product_id` and `stock_alerts.variant_id`; both foreign keys now have leading-column index coverage.
- The live migration catalog also records `20261215215735_harden_public_catalog_rpc_and_postgres_function_defaults_v1`. Its SQL body was not returned by the Supabase migration-list interface and no matching source file was found in this repository during this snapshot. The applied migration is recorded in the manifest; its exact body should be recovered from the authoring environment before attempting a full replay/restore.


- `routines/live-public-catalog-rpc-snapshot-20261215.sql`: current live definitions for `zy_assistant_reply`, `zy_category_counts`, and `zy_report_app_event` after the catalog RPC hardening change. This is a function-definition snapshot, not the unavailable original migration body.
- Public `SECURITY DEFINER` function audit (2026-12-15): 111 functions checked; all 111 have an explicit per-function `search_path` setting. Thirteen anonymous-executable SECURITY DEFINER functions remain because they support public storefront/catalog/checkout, campaign-click tracking or app diagnostics. The campaign-click wrapper is input-limited and the internal `private` schema is no longer usable by `anon`.
- Stock-alert foreign-key review (2026-12-15): `stock_alerts.product_id` and `stock_alerts.variant_id` now each have a dedicated index. All three foreign keys on `stock_alerts` have leading-column index coverage.


## Public RPC smoke test

- `tests/public_rpc_smoke_test.sql` exercises the customer-facing read-only RPC contract as the `anon` database role. It checks that direct reads of `workspaces` and anonymous access to the `private` schema remain blocked while the intended storefront, store-profile, shipping-quote, category, assistant, payment-options, review and campaign-click RPCs remain callable.
- The script uses a transaction and ends with `ROLLBACK`, so any test-function side effects do not persist. Re-run it after changing public RPC permissions or function definitions.


## Internal-schema access hardening (2026-12-16)

- `migrations/20261215224105_revoke_anon_private_schema_access_v1.sql`: revokes anonymous USAGE on the `private` schema and anonymous EXECUTE on its functions. The public campaign-click wrapper was changed to a narrowly scoped `SECURITY DEFINER` function with an empty search path and a 128-character input ceiling, so public campaign tracking remains available without granting anonymous access to internal helpers.
- Verification: `anon` no longer has `USAGE` on `private`; `authenticated` retains the schema access and helper permissions needed by the existing `place_order` and team-permission wrappers. The read-only anonymous RPC smoke test passes all 13 checks.
- The live migration catalog also records five concurrent migrations from 2026-12-15 22:04–22:21 UTC: `align_merchant_workspace_request_review_with_edge_api_v1`, `preserve_customer_access_when_account_requests_are_rejected_v1`, `align_workspace_metadata_rls_with_platform_domain_read_grants_v1`, `align_manageable_store_list_with_delegated_domain_views_v1`, and `close_legacy_store_reactivation_team_override_and_platform_grant_gaps_v1`. Their exact SQL files were not found in the repository during this snapshot. They are listed in the migration manifest but must be recovered from the originating change history before attempting a complete replay.
