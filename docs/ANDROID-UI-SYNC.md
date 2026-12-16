# Android UI and backend connection — standalone client

## Runtime architecture
- Android application ID: `com.souqstyle.marketplace`
- App name: `سوق ستايل`
- UI delivery: local Capacitor assets bundled from `www/`; there is no remote `server.url` and the UI does not load the Floot website.
- Existing backend: `https://cceszlvajepbwfqfzphj.supabase.co/functions/v1/anqah-api`
- Current backend: Edge Function `anqah-api` version 36 (ACTIVE).
- Session transport: opaque session token in `x-anqah-token`, persisted locally on the device.
- Database: the existing live Supabase project `cceszlvajepbwfqfzphj`; no replacement database is created.

## Client features
- Arabic-first responsive storefront, categories, search, store directory, offers, product details and wishlist.
- Product sizes/colors and active variant selection; the selected variant ID is sent to the server-side cart.
- Guest basket saved locally and merged into the existing server cart after sign-in.
- Sign-in, account registration, customer orders, notifications and order status history.
- Cash-on-delivery checkout. The server creates a separate order per store and calculates regional delivery and free delivery.
- Merchant store request and review flow.
- Store workspace with published product creation, per-size/per-color variant stock matrix, and seller order status updates.
- Permission-scoped admin dashboard for account/store request review and developer-controlled platform permission grants.

## Security and data boundaries
- No Supabase service-role key, database connection string or privileged secret is included in the Android bundle.
- The client calls the existing Edge Function; it does not read private database tables directly.
- The Supabase public publishable key is sent in the `apikey` header to identify the project at the gateway.
- The opaque app session is sent separately in the HTTPS `x-anqah-token` header; it is not a Supabase JWT and is not placed in `Authorization`.
- Route authorization, workspace isolation and permission checks on the server remain authoritative. Hiding a client button is not a security control.
- The Edge Function gateway setting `verify_jwt = false` is intentional for the existing custom-session API contract. Do not change it without migrating and testing all clients.
- Product imagery is served from the URLs already stored for product records; a network connection is needed for live data and remote images.

## Build and test
1. Keep the app UI in `www/index.html`, `www/styles.css`, and `www/app.js`.
2. Keep Capacitor configured with `webDir: "www"` and do not add a remote `server.url`.
3. Run `node --check www/app.js`.
4. Build with the GitHub Actions workflow `.github/workflows/android-apk.yml`.
5. On a real Android device test: catalogue, sign-in, guest basket merge, chosen size/color variant, server cart, checkout, buyer orders, seller workspace, and admin permission scope.
6. Keep the same debug keystore secret configured for successive APKs so Android can install updates without a signature mismatch.

## Current scope limits
- This is a standalone locally bundled Capacitor client, not a native Kotlin rewrite.
- Live catalogue, authentication, checkout and account data require internet access to the existing Supabase backend.
- Merchant product creation supports an initial variant stock matrix. Existing variant editing and inventory movement screens still require separate enhancement.
- Seller screens currently display published catalogue products and the order workflow exposed by the current API; they are not a complete inventory/finance management console yet.
- End-to-end device verification is still required before calling this a production-ready release.

## Build 10 result (2026-12-16)
- GitHub Actions Build 10 completed successfully and published the APK as `souq-style-android-build-10`.
- The app sends the project's publishable API key in the `apikey` header and keeps the opaque app session separate in `x-anqah-token`.
- The client code does not include a service-role key, and the packaged Capacitor config has no remote `server.url`.
- APK SHA-256: `100d5b6d71180b2665e836e85de674777ea63fe978237fa03aaffc4a5c291cd6`.

## Build 11 — seller variant matrix

- Edge Function v36 accepts a validated array of size/color variants and creates the product plus variants in one transaction.
- Product stock is initialized from the sum of variant stock; each variant keeps its own stock quantity and stable ID.
- The app's seller form accepts rows in the format `size | color | stock | #HEX | SKU`; use `-` for a missing size or color.
- The APK was built successfully with a JavaScript syntax-check step before Android generation.

## Build 13 — seller stock controls

- The seller workspace displays each active size/color variant and its current stock.
- Accounts with the store-scoped `inventory.manage` permission can increase or decrease stock with a quantity and a note.
- Each change calls the v36 API inventory adjustment action. The database records the movement/audit event and updates the branch stock through the existing routines. The app does not directly edit stock columns.
- API update requires internet access; no stock edit is queued offline.

## Build 13 artifact verification

- Run: [49691510065](https://github.com/Abomoh2027/SouqStyle-Android/actions/runs/49691510065) — completed successfully.
- Release: [souq-style-android-build-13](https://github.com/Abomoh2027/SouqStyle-Android/releases/tag/souq-style-android-build-13).
- APK size: 4,082,015 bytes. SHA-256: `24baba3899c198ba3e84fbe2feb848db1b5aaf297e856a62569ed668a161f8f1`.
- Package version: `1.3.0`.
- Verified inside the APK: local `app.js`, `styles.css`, `index.html`; app ID `com.souqstyle.marketplace`; public `apikey`; custom `x-anqah-token`; inventory adjustment action and controls. No Floot host, remote `server.url`, or `service_role` marker was present in the inspected client assets.
