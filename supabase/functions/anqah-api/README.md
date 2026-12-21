# Souq Style — Supabase Edge API

Active deployed version: **55 (ACTIVE)** as of 2026-12-22.

## Database connection

- The function prefers Supabase's managed `SUPABASE_DB_URL` environment variable.
- `ANQAH_DB_URL` is retained only as a backwards-compatible fallback.
- The standalone Android client never contains database connection strings, service-role keys, or other server secrets.
- Public catalogue search accepts a bounded `q` term and applies Arabic/English name and description, brand, store-name and category-name matching in PostgreSQL, while retaining published-product / active-store visibility constraints. Product name, brand and both description languages use trigram indexes. Exact active subcategory filtering is also applied in PostgreSQL before product rows are loaded.
- Postgres.js is configured with one connection, `prepare: false`, and SSL required for the Supabase transaction pooler.

## Session and permission model

- Gateway `verify_jwt = false` is intentional for the existing opaque app session token sent as `x-anqah-token`.
- A Supabase public publishable key is sent separately in `apikey`.
- Developer identity is resolved from the protected developer registry; platform administrators require explicit grants.
- Store permissions are scoped by workspace membership. Sensitive stock changes require `inventory.manage`; stock discrepancy reads require `inventory.view`.
- Product creation and image upload both require store-scoped `products.manage`. Images are uploaded server-side to the existing public `product-media` bucket under `{workspaceId}/{userId}/{uuid}.{jpg|png|webp}` paths.
- The Android app sends compressed image data only. The server verifies MIME type, file signature, file size, image count and the caller's store permission before uploading. The service key is never sent to the device.
- Product image upload supports up to three JPEG/PNG/WebP images per product, with a 1.2 MB server-side limit per compressed image. Public product details return up to five stored image URLs.
- Product/review upload failures return user-safe Arabic messages. Full database errors remain in server logs only.
- Public catalog reads are covered by the GitHub Actions backend smoke test, alongside health and unauthenticated access checks.

## Product and inventory API

- The products POST route accepts up to 100 validated size/color variants and inserts the product plus variant rows in one transaction. Product stock is initialized from the sum of its variants; products start with zero reviews and no synthetic rating.
- Product photos can be selected in the Android UI from the local photo picker, previewed, removed before submit and uploaded with the product.
- The products PATCH route accepts `action: "adjustVariantStock"`, product ID, optional active variant ID, integer delta and note. It requires store-scoped `inventory.manage`, sets the custom-session user's identity inside a DB transaction and calls `public.adjust_workspace_inventory`.
- The products GET route accepts `inventoryReport=1` and a workspace ID. It requires `inventory.view` for that store and calls `public.inventory_discrepancies` under the current app user identity. It returns product/variant label, catalog stock, and total branch stock. This endpoint is read-only and never auto-reconciles stock.

## Reviews and moderation

- Reviews can be submitted only for products in a delivered order and remain unpublished until moderator approval.
- Review photos are stored in the private `review-media` bucket with a maximum of three photos per review. The server checks image magic bytes and generates signed URLs for viewing.
- Review reports and moderation decisions are handled server-side. The audit history is limited by the developer/platform permission model.

## Database fix — migration 84

The branch inventory movement trigger updates an existing row before attempting to insert a new one. This avoids a CHECK constraint failure when negative proposed INSERT rows are validated before ON CONFLICT processing. A rollback-only test passed for paired increase/decrease on both variant and general product stock; overdraw attempts were rejected.

## Customer account onboarding

- The sign-in dialog remains open while the user taps or edits the email/password fields. It closes only through its close button, Escape, or a direct tap on the backdrop outside the dialog.
- Authentication errors are shown inside the existing form; entered values remain intact so the user can correct the data without restarting.
- New accounts require a full name, a valid email address, an international phone number with country code (8–15 digits), and an 8–128 character password. The client also confirms that both password fields match.
- Password confirmation is checked by the client and is never stored. Server-side signup validation is authoritative.
- Successful customer account creation records an `auth.signup` audit event with role/account type and a phone-present flag only; it never includes a password or raw phone number.
- Existing accounts are not forced to change their saved passwords during sign-in.

## Expanded shopping taxonomy

- Public home categories include clothing, shoes, bags, home furnishings/furniture, home essentials/kitchen, beauty and personal care, and accessories.
- The backend maps recognized home-furnishing and household category slugs into the same top-level filters used by the storefront. No new tables are required.
- The APK pipeline runs a small authentication/catalog UI contract check to prevent accidental regression of the dialog dismissal fix and category list.

## Private delivery addresses

- The existing `public.addresses` table is reused; no duplicate address table or migration is introduced.
- `GET/POST/PATCH/DELETE /api/addresses` requires a valid Souq Style app session and filters every query by the session user's ID.
- The API validates recipient, international phone, city, district and address lengths against the database checks.
- Default-address changes use a per-user transaction lock. Adding the first address makes it default; deleting a default promotes the newest remaining address.
- The client clears cached addresses when the session is cleared, shows CRUD controls in the account page and pre-fills checkout from the saved default address.
- The API never returns addresses for other users. RLS policies remain enabled on the existing table.

## Home category product types

- `furnishings` products are stored as `home_furnishings`.
- `home` products are stored as `home_essentials`.
- The database check constraint and Edge API resolver accept both values so home goods remain consistently typed as well as categorized.

## Migration history

- `20261221224720_expand_product_types_for_home_categories_v1` extends the validated `products.product_type` constraint to include `home_furnishings` and `home_essentials`.

- Seller product creation now offers category-specific subcategory options for clothing, footwear, bags and travel bags, furnishings, kitchen/home essentials, beauty, and accessories. The selected subcategory slug is stored on the category record; the API still derives a consistent main category and product type.
