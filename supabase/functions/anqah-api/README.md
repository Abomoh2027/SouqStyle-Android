# anqah-api Edge Function

Source mirrored byte-for-byte from the active Supabase deployment on 2026-12-16: **version 36 (ACTIVE)**.

Files: `index.ts`, `core.ts`, `db.ts`, `schema.ts`, `routes_public.ts`, `routes_orders.ts`, and `routes_admin.ts`. The source in this directory was compared with the live deployed function; all seven files match version 36 at the time of synchronization.

## Authentication and permissions

- The gateway setting is intentionally `verify_jwt = false`. This API uses its own opaque custom session token in `x-anqah-token`; route handlers validate the session and apply permissions. Do not replace this contract with a gateway JWT requirement without changing and testing both Android and web clients.
- The developer identity is checked against the protected `private.developer_accounts` registry, not trusted from a profile role string alone.
- Platform administrators receive only the explicit domain permissions recorded in `public.platform_permission_grants`. A `system_admin` role by itself does not grant unrestricted developer access.
- Store-staff permissions remain scoped to their store membership. Sensitive platform changes are audited and developer-only where required.
- Merchant trial state, fee accrual and settlement are handled against the live database routines and authoritative `platform_fees` ledger.

## Server secrets

The function reads server-side environment variables including `ANQAH_DB_URL`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`. Values are intentionally absent from this repository. Keep them in Supabase Function Secrets; never include service-role credentials in GitHub, Android resources or browser JavaScript.

## Deployment contract

The active deployed function is version 36 and currently has `verify_jwt = false`. This directory is a source mirror, not a deploy action. After changing any file here, review the diff, test it against a non-production branch where possible, and deploy explicitly to the intended Supabase project. Do not deploy an older snapshot over the active function.

## v33 cart variant update

Active product variants are included in product payloads. Cart lines persist the selected `variantId`, and the API validates the selection and current stock before accepting the line. This connects the existing checkout variant stock decrement to the selected option without introducing a second database or a second session system.


Version 34 also derives the product-level stock display from the active variant stock sum where applicable. The underlying variant quantities remain the source of truth for checkout.


## v35 — transactional variant stock creation

Product creation may now include up to 100 active size/color variant rows. The API validates labels, duplicate combinations, stock quantities, optional color HEX/SKU/barcode/image metadata, and creates the product plus variants in one database transaction. Product-level stock is initialized to the sum of variant stock. New products start with a zero rating and zero reviews; no synthetic rating is assigned.


## v36 inventory adjustment

The products PATCH endpoint accepts `action: "adjustVariantStock"`, a product ID, optional active variant ID, delta and note. The endpoint requires `inventory.manage` for the product workspace and calls the existing `public.adjust_workspace_inventory` routine inside a DB transaction after setting the authenticated custom-session user's identity. The DB routine writes the inventory movement and audit row and updates product/variant plus branch stock atomically.
