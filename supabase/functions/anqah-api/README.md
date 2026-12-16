# anqah-api Edge Function

Active deployed version: **37 (ACTIVE)** as of 2026-12-16. Seven source files are mirrored in this directory and the route file is synchronized with the live deployment.

## Session and permission model

- Gateway `verify_jwt = false` is intentional for the existing opaque app session token sent as `x-anqah-token`.
- A Supabase public publishable key is sent separately in `apikey`.
- Developer identity is resolved from the protected developer registry; platform administrators require explicit grants.
- Store permissions are scoped by workspace membership. Sensitive stock changes require `inventory.manage`; stock discrepancy reads require `inventory.view`.
- Do not put database URLs, service-role keys or other server secrets in the Android bundle or GitHub.

## v35 — product variant creation

The products POST route accepts up to 100 validated size/color variants and inserts the product plus variant rows in one transaction. Product stock is initialized from the sum of its variants; products start with zero reviews and no synthetic rating.

## v36 — stock adjustment

The products PATCH route accepts `action: "adjustVariantStock"`, product ID, optional active variant ID, integer delta and note. It requires store-scoped `inventory.manage`, sets the custom-session user's identity inside a DB transaction and calls `public.adjust_workspace_inventory`. The database records inventory movements and audit events and updates both catalog and branch inventory.

## v37 — discrepancy report

The products GET route accepts `inventoryReport=1` and a workspace ID. It requires `inventory.view` for that store and calls `public.inventory_discrepancies` under the current app user identity. It returns product/variant label, catalog stock, and total branch stock. This endpoint is read-only and never auto-reconciles stock.

## Database fix — migration 84

The branch inventory movement trigger now updates an existing row before attempting to insert a new one. This avoids a CHECK constraint failure when negative proposed INSERT rows are validated before ON CONFLICT processing. A rollback-only test passed for paired increase/decrease on both variant and general product stock; overdraw attempts were rejected.
