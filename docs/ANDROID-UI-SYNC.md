# Android UI and backend connection — standalone client

## Runtime architecture
- Android application ID: `com.souqstyle.marketplace`
- App name: `سوق ستايل`
- UI delivery: local Capacitor assets bundled from `www/`; there is no remote `server.url` and the UI does not load the Floot website.
- Existing backend: `https://cceszlvajepbwfqfzphj.supabase.co/functions/v1/anqah-api`
- Current backend: Edge Function `anqah-api` version 34 (ACTIVE).
- Session transport: opaque session token in `x-anqah-token`, persisted locally on the device.
- Database: the existing live Supabase project `cceszlvajepbwfqfzphj`; no replacement database is created.

## Client features
- Arabic-first responsive storefront, categories, search, store directory, offers, product details and wishlist.
- Product sizes/colors and active variant selection; the selected variant ID is sent to the server-side cart.
- Guest basket saved locally and merged into the existing server cart after sign-in.
- Sign-in, account registration, customer orders, notifications and order status history.
- Cash-on-delivery checkout. The server creates a separate order per store and calculates regional delivery and free delivery.
- Merchant store request and review flow.
- Store workspace with published product creation and seller order status updates.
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
- Merchant product creation in this client currently creates a product with its basic sizes/colors text; full per-variant inventory creation/editing remains a separate seller-workspace enhancement.
- Seller screens currently display published catalogue products and the order workflow exposed by the current API; they are not a complete inventory/finance management console yet.
- End-to-end device verification is still required before calling this a production-ready release.
