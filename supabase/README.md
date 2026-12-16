# Supabase backend — Souq Style

- Project ref: `cceszlvajepbwfqfzphj`
- Project URL: `https://cceszlvajepbwfqfzphj.supabase.co`
- Region: `ap-southeast-2`
- PostgreSQL major version: 17
- Edge Function: `anqah-api` — live deployment **version 36 (ACTIVE)**, source mirror synchronized 2026-12-16
- Public schema inventory: 48 base tables and 2 views; RLS enabled on all 48 base tables at the last catalog snapshot
- Applied migration history: **84 records**, verified against the live Supabase migration list on 2026-12-16

## Repository contents

- `functions/anqah-api/`: seven source files synchronized byte-for-byte from the active Edge Function version 36. The mirror was compared with the live deployment before this update.
- `types/database.types.ts`: generated TypeScript database schema types.
- `database-inventory.json` and `database-schema-catalog.json`: table/column/RLS metadata, storage bucket settings, extensions, constraints, indexes, functions, views and triggers; no customer rows.
- `snapshots/` and `routines/`: schema, security, trigger and database-routine source snapshots for review and controlled reconstruction.
- `migrations/applied-migrations.json`: catalog of the 84 migration versions and names applied to the live project. It is not a replayable migration chain.

## Live database and backup warning

The Supabase project is already live and contains application data. This GitHub repository does not contain user profiles, passwords/hashes, addresses, sessions, orders, product rows, payment proofs, notifications, audit events or other live application records. Do not export live user data to this public repository.

The migration manifest is **not** a schema dump: the migration listing API returns applied versions and names, not their SQL bodies. Therefore this repository is not a full disaster-recovery backup and cannot recreate the current database from an empty project. Several applied migrations, especially concurrent changes recorded after 2026-12-15 22:03 UTC, still do not have their original SQL body mirrored here. A secure schema/data backup must be made separately, stored privately, and restore-tested before being relied upon.

## Edge Function secrets and authentication

The Edge Function source consumes server-side environment variables including `ANQAH_DB_URL`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`. Secret values are intentionally absent. Configure them only as Supabase Function Secrets; never put them in GitHub, Android resources or browser JavaScript.

The deployed function has `verify_jwt = false` intentionally to preserve the custom opaque-session token contract used by Android and web clients. The gateway flag is not a public-access authorization policy: route-level session, permission and workspace-scope checks must remain in place and be reviewed for every new route.

## Permission and business rules

- Developer identity is verified using the protected `private.developer_accounts` registry.
- Platform administrator rights are delegated explicitly through `public.platform_permission_grants`; a platform role alone does not confer all permissions.
- Store staff are restricted to their own active workspace membership and explicitly granted permissions.
- Store approval synchronizes the one-month trial window; platform fees use the authoritative `platform_fees` ledger.
- Free delivery applies from 8,000 YER. Normal regional delivery fees remain configured per store.
- Platform-permission changes and sensitive administrative operations are audited.

## Storage

The bucket inventory is in `database-inventory.json`. The `payment-proofs` bucket is private. Storage objects and payment evidence remain in Supabase Storage and are not mirrored here.

## Source-of-truth boundaries

The live Supabase database and deployed Edge Function are the backend source of truth; the seven-file copy here is a verified source mirror as of 2026-12-16. The Floot project remains the source of truth for the current storefront/web UI. The Android repository still packages a Capacitor shell that loads the published website; the partial `floot-source-snapshot/` is not a complete standalone export of every Floot page, component, helper, endpoint and style.

## Database reconstruction snapshots

The repository includes:

- `database-schema-catalog.json`: catalog of 50 public relations (48 base tables and 2 views), 461 base-table columns, 280 constraints, 194 indexes, 96 RLS policies, 58 triggers, 215 public/private routines and 2 views.
- `snapshots/public-tables-schema.sql`: public table, column, sequence, constraint and index DDL snapshot.
- `snapshots/public-security-views-triggers.sql`: RLS enablement, policy, view and trigger DDL snapshot.
- `routines/database-routines-001-100.sql`, `101-200.sql`, and `201-215.sql`: source text for all 215 functions read from the live PostgreSQL catalog.

These SQL files are documentation/reconstruction sources, not a ready-to-run migration chain. They may rely on Supabase-managed schemas, roles, extensions and dependencies between files. Test only on a separate empty Supabase project/branch and reconcile grants, storage configuration and Auth settings before any restore. Never run these snapshots against the existing populated production database.

## Migration and security notes

- `migrations/20261215212328_use_store_city_for_featured_stores.sql` changes the featured-stores RPC to read the city stored on the merchant workspace rather than the owner's personal address.
- `migrations/20261215220328_index_stock_alerts_foreign_keys.sql` adds indexes for `stock_alerts.product_id` and `stock_alerts.variant_id`.
- `migrations/20261215224105_revoke_anon_private_schema_access_v1.sql` revokes anonymous USAGE on the `private` schema and anonymous EXECUTE on its functions. The campaign-click wrapper remains narrowly scoped so public campaign tracking can work without anonymous access to internal helpers.
- `migrations/20261215230646_align_product_store_fk_and_remove_duplicate_checks.sql` aligns `products.store_id` (`NOT NULL`) with `ON DELETE RESTRICT`, then removes five redundant CHECK constraints already covered by validated equivalents. No application rows were deleted or rewritten.
- `migrations/20261215231042_preserve_store_attribution_for_historical_ledgers.sql` changes the store references on orders, order items and legacy platform commissions to `ON DELETE RESTRICT`. Close or suspend a store instead of hard-deleting its workspace so historical sales and commission attribution remain intact.
- `migrations/20261215231434_retire_legacy_platform_commission_writer.sql` retires the old order-insert writer to `platform_commissions`. Existing rows and the legacy cancellation cleanup remain intact; new platform fees are recorded once in `platform_fees` when the order is delivered and are settled from that ledger.
- The 83-row migration manifest was compared with the current live migration list; versions and names match in order. The original SQL bodies for some applied concurrent migrations are still missing, so this does not constitute a full restore chain.
- The latest Supabase security linter reports 13 anonymous-executable and 106 authenticated-executable `SECURITY DEFINER` function findings. These are advisory findings, not all confirmed vulnerabilities: public catalogue functions are intentionally callable, and privileged routines must continue to enforce identity, permission and workspace checks. The linter also reports leaked-password protection disabled in Auth; that setting must be reviewed in the Supabase Auth dashboard.
- The public RPC smoke-test script in `tests/public_rpc_smoke_test.sql` uses a transaction and ends with `ROLLBACK`; rerun it after changing public RPC permissions or definitions. All 13 checks passed after the latest schema change.
- `tests/product_store_integrity_test.sql` is a read-only integrity audit for product/workspace ownership, order-line store/product/variant consistency and platform-fee store consistency. All 13 checks passed against the live data snapshot on 2026-12-16.
- `tests/commission_ledger_single_source_test.sql` verifies the retired legacy writer, active delivery-fee trigger, retained legacy cancellation cleanup, RLS protection, unique fee-per-order rule and ledger referential consistency. All 9 checks passed against the live project on 2026-12-16.


## Edge Function v33 — active product variants in cart (2026-12-16)

- Product catalogue responses now include active variant identifiers, size/color labels, image and stock quantity.
- Cart items retain their selected `variant_id`; the cart API validates the variant belongs to the product and has sufficient stock before inserting/updating the line.
- Checkout can now decrement the matching `product_variants.stock_quantity` for the chosen size/color. The existing checkout transaction and per-store order/commission logic remain unchanged.
- The migration manifest was re-synchronized and compared against the live list: 82 migration version/name records match in order.


## Edge Function v34 — aggregate variant stock for product cards (2026-12-16)

The API now exposes the sum of active product-variant stock as the product-level stock value when variants exist. This keeps catalogue availability indicators aligned with selectable size/color inventory; it does not alter stock quantities or order rows.


## Edge Function v35 — transactional variant stock matrix (2026-12-16)

The product creation endpoint accepts an optional variant array. It checks duplicate size/color combinations, field lengths, color HEX syntax, SKU/barcode limits and integer stock values, then inserts the product and all variant rows in one transaction. Parent stock is initialized to the variant-stock sum. The product is not assigned a synthetic rating on creation.


## Edge Function v36 — permission-scoped inventory adjustment (2026-12-16)

- The products PATCH API now accepts `action: adjustVariantStock` and calls the existing `public.adjust_workspace_inventory` routine within a transaction after setting the authenticated custom-session user identity.
- The endpoint requires `inventory.manage` scoped to the product store. It validates the selected active variant, limits the delta to non-zero integer values with absolute magnitude no greater than 10,000, and returns the authoritative new stock.
- The branch inventory trigger was fixed in migration `20261216011345_fix_branch_inventory_adjustment_update_before_insert_v1`. It updates an existing branch row before attempting an insert so negative stock deltas are not rejected by the row-level non-negative CHECK constraint before conflict handling.
- Rollback-only QA passed for a +1/-1 pair: variant and primary-branch stock both returned to their starting values; zero QA movement records remained.
