# Supabase backend — Souq Style

- Project ref: `cceszlvajepbwfqfzphj`
- Project URL: `https://cceszlvajepbwfqfzphj.supabase.co`
- Region: `ap-southeast-2`
- PostgreSQL major version: 17
- Edge Function: `anqah-api` — live deployment **version 57 (ACTIVE)**, source mirror synchronized 2026-12-22
- Applied migration history: **98 records**, verified against the live Supabase migration list on 2026-12-22

## Repository contents

- `functions/anqah-api/`: seven source files mirrored from the deployed function; keep the mirror synchronized with the live deployment.
- `migrations/applied-migrations.json`: catalog of the 98 applied migration versions and names. It is not a replayable migration chain.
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


- Historical API v38 scoped effective store permissions to active memberships of active store workspaces. Public product details and listings explicitly enforce publication and active-store visibility despite the server-side database connection; inventory-only staff can no longer edit product pricing/content, and adding a cart item rechecks active store status.
- Historical API v38 required a delivered order line before accepting a review, attaches the review to that order, queues new reviews for moderation, and limits deletion of other users' reviews to store product managers or platform moderators.
- `migrations/20261216213109_restrict_profile_password_hash_to_server.sql` and `migrations/20261216213139_restrict_profile_password_hash_to_server.sql` both apply the same idempotent column-grant restriction. Their duplicate records are preserved in the manifest exactly as reported by Supabase. `authenticated` and `anon` cannot read `profiles.password_hash`; the server-side `service_role` retains access for login verification.
- `tests/profile_hash_privilege_test.sql` passed 11 checks. `tests/store_owner_tenant_isolation_test.sql` passed 25 checks using an active store owner without platform-wide privileges.

## Core business rules

- Platform commission: 1% after the store's one-month free trial.
- Free delivery threshold: 8,000 YER.
- Regional delivery rates remain store-configurable.
- Merchant approval starts the trial; customers do not create an active store without approval.

## Recovery warning

The migration manifest lists applied versions only. It is not a full migration SQL chain or a full database backup. Back up and restore-test the live schema and data separately in a private location before relying on disaster recovery.


- Historical API v54 closed an unauthenticated-by-permission trial-extension path: extending a store trial now requires `platform.merchants.approve` (or developer authority) and a real store workspace.
- Historical API v54 scoped staff permission delegation to an active membership in an active store, an active staff account, and a delegable non-platform permission. Owners and self-membership changes are rejected.
- Creating staff accounts now requires an active store workspace even for platform-level user managers. Re-approving a staff request clears old membership overrides before reactivation, so removed staff do not regain stale delegated permissions.
- `tests/admin_routes_security_static_test.ts` adds source-level regression checks for these route guards. Run with `deno test supabase/tests/admin_routes_security_static_test.ts`.


- Migration `20261221234412_20261222024500_align_payment_proof_storage_scope_with_order_permissions_v1.sql` aligns the private payment-proof storage read policy with the explicit `orders.view` permission helper. Platform administrators without `orders.view_all` or `platform.orders.manage` no longer inherit global proof-image access; store staff remain scoped to active, authorized stores.
- The same migration corrects the store payment-proof queue's recipient-name fallback to read `shipping_address.name` written by the checkout API, while retaining historical `recipient_name` compatibility.
- API v56 runs order-status compare-and-set updates inside a transaction with the verified app-session user ID set locally for database triggers. Cancellation restock movements and order-event audit actors can therefore retain the responsible user instead of a null actor.
- `tests/payment_returns_security_test.sql` passed 28 checks covering payment storage privacy, store and platform scoping, return workflow permissions, customer ownership, RLS and direct table grants. `tests/order_routes_security_static_test.ts` adds regression checks for order API scope and trigger attribution.


- API v57 registers `GET/POST /api/payments` and `GET/POST /api/returns` for the standalone Android client's custom `x-anqah-token` session.
- Payment routes support customer proof status, owner-verified private image upload, signed store proof queues (15-minute URLs), proof approval/rejection and recording collected payments. Return routes support customer requests, store review, refund references and a permission-gated platform queue.
- Every RPC call sets the already-verified app user ID only within a database transaction, allowing the existing security-definer procedures to enforce the same ownership and workspace grants as normal authenticated database calls. The service key is never sent to the client.
- `tests/payments_returns_routes_security_static_test.ts` adds source regression checks for route registration, session identity, proof image validation and role-specific workflow permissions.

## KMSVN backend — SouqStyle Android

This is a separate Supabase project from the legacy `cceszlvajepbwfqfzphj` backend documented above. Do not point the legacy `supabase/config.toml` project link or its `anqah-api` deployment at KMSVN as part of routine maintenance.

- Project ref: `kmsvnkjethemjvwtafgp`
- Project URL: `https://kmsvnkjethemjvwtafgp.supabase.co`
- Region: `ap-northeast-1`
- Edge Function: `souqstyle-api` — live deployment **version 14 (ACTIVE)** as of 2027-01-01.
- The function intentionally retains `verify_jwt = false` because its entrypoint includes public health/catalog routes and performs its own Supabase Auth user lookup for protected routes. The verified caller JWT is forwarded to PostgREST and Storage so database RLS remains authoritative.
- API v14 returns the persisted `order_items` with each newly created order, including orders split by store, rather than returning an empty `items` array until a later refresh. Database checkout remains authoritative for stock, totals, delivery fees, and commissions.
- `tests/souqstyle_checkout_lifecycle_static_test.ts` covers transactional checkout, immediate order-line readback, customer payment-proof restrictions, and supported fulfillment status updates.
- The API now rejects Supabase Anonymous Auth identities (`is_anonymous = true`) in its central `currentUser` guard before profile reads or protected route logic. Do not use editable `user_metadata` fields for roles or permissions; those are read from the database profile and permission tables.
- The current phase's applied SQL files are recorded under `kmsvn-migrations/`. This folder is a maintained record of selected KMSVN changes, not a complete replayable migration chain or a full backup. The live KMSVN migration list is authoritative for what has actually been applied.
- The latest recorded migration files from this phase are:
  - `20270101014103_block_anonymous_auth_users_with_restrictive_rls_v1.sql`
  - `20270101014217_align_public_variant_visibility_and_storage_anon_acl_v1.sql`
  - `20270101014420_scope_public_payment_methods_and_subscription_plans_v1.sql`
  - `20270101014539_split_public_and_authenticated_lookup_reads_v1.sql`
  - `20270101015845_grant_public_store_display_columns_for_catalog_v1.sql`
  - `20270101125122_use_global_platform_commission_after_store_trial.sql`
  - `20270101125328_align_commission_dashboard_rate_with_trial_end.sql`
  - `20270101125441_auto_accrue_commission_after_paid_delivery.sql`
  - `20270101125530_run_commission_recalc_before_delivery_ledger.sql`
  - `20270101130010_add_auditable_commission_collection_with_fifo_allocations.sql`
  - `20270101130240_report_only_delivered_uncollected_commission_balances.sql`
- `tests/souqstyle_api_auth_guard_static_test.ts` adds source-level regression checks for the anonymous-user guard, database-backed roles, and the public health endpoint. Run it from the repository root with:
  `deno test --allow-read=supabase/functions/souqstyle-api/index.ts,supabase/kmsvn-migrations/20270101125122_use_global_platform_commission_after_store_trial.sql,supabase/kmsvn-migrations/20270101125328_align_commission_dashboard_rate_with_trial_end.sql,supabase/kmsvn-migrations/20270101125441_auto_accrue_commission_after_paid_delivery.sql,supabase/kmsvn-migrations/20270101125530_run_commission_recalc_before_delivery_ledger.sql,supabase/kmsvn-migrations/20270101130010_add_auditable_commission_collection_with_fifo_allocations.sql,supabase/kmsvn-migrations/20270101130240_report_only_delivered_uncollected_commission_balances.sql supabase/tests/souqstyle_api_auth_guard_static_test.ts supabase/tests/souqstyle_checkout_lifecycle_static_test.ts supabase/tests/commission_after_trial_policy_static_test.ts supabase/tests/commission_dashboard_rate_static_test.ts supabase/tests/delivered_commission_trigger_static_test.ts supabase/tests/commission_trigger_order_static_test.ts supabase/tests/commission_collection_static_test.ts`.

The post-trial commission migration now reads the global `platform_commission_pct` setting for every store owner role and derives the free-trial cutoff from `stores.trial_ends_at` (falling back to one month after store creation). `tests/commission_after_trial_policy_test.sql` recalculates eligible sample orders inside a transaction and rolls back its changes. The commission collection dashboard now reports the effective rate (0% during trial, configured platform rate afterward) instead of the stale `stores.commission_rate` value. The database now creates the commission accrual ledger automatically when a fully paid order transitions to delivered; this accrual does not mark the merchant's fee as collected. The order commission recalculation trigger is explicitly ordered before delivery-ledger creation, ensuring the ledger snapshots the final recalculated commission. Commission receipts are now recorded in separate append-only collection records with store-scoped order allocations, FIFO allocation, partial-payment support, and authenticated read-only access. Only developer/admin users or users holding `commissions.report` can record a collection. Reports and WhatsApp reminders now include only delivered, fully paid, ledger-backed balances net of prior collections; unfulfilled orders are excluded.

The public catalog's main-category aliases also match the active database slugs: clothing includes men/women/kids/abayas/sport, furnishings includes `home_furnishing`, and home tools include `home_tools`. The KMSVN security verification for this phase found no critical security issues and no performance warnings. It also verified that anonymous Auth users are rejected by the new restrictive RLS layer, public variants inherit active product/store visibility, and public payment/subscription lookup results include active values only. The public catalog now reads only the approved store display columns; `name_en` and `slug` are granted at column level to `anon`, while `owner_id` remains inaccessible and table-wide `SELECT` remains ungranted.

