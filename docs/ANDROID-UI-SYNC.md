# Android UI and backend connection — standalone client

## Runtime architecture
- Android application ID: `com.souqstyle.marketplace`
- UI delivery: local Capacitor assets in `www/`; no remote `server.url` and no Floot WebView host.
- Existing backend: Supabase project `cceszlvajepbwfqfzphj`.
- Edge Function: `anqah-api` v37 (ACTIVE).
- Authentication headers: public `apikey` plus the separate opaque app session `x-anqah-token`.
- Database: existing live project; no new database is created.

## Client functionality
- Arabic/English storefront, category browsing, search, stores, offers, product details and wishlist.
- Product creation with per-size/per-color stock variants.
- Stock increase/decrease controls for accounts with store-scoped `inventory.manage`.
- Read-only catalog-versus-branch stock discrepancy report for accounts with `inventory.view`.
- Guest basket preservation and retry of incomplete guest-to-server cart merges.
- Sign-in/sign-up, server cart, COD checkout, customer orders, notifications and seller order status updates.
- Store request and permission-scoped platform administration views.

## Inventory rules and audit
- Stock adjustments call the v36 API action which wraps `public.adjust_workspace_inventory` in a transaction.
- Every adjustment records an inventory movement and audit event. The branch inventory trigger applies the delta to the default primary branch unless a branch context is provided server-side.
- Negative stock is rejected. The client does not write inventory columns directly.
- The discrepancy report is read-only. It compares catalog quantities with the aggregate of branch inventory and does not apply a correction.
- At the last read-only check, 9 pre-existing discrepancies were found across four stores (branch aggregate greater than catalog stock by 1–2 units); these were left untouched for owner review.

## Build and verification
1. Local files: `www/index.html`, `www/styles.css`, `www/app.js`.
2. Capacitor uses `webDir: www` with no `server.url`.
3. GitHub Actions runs `node --check www/app.js` before Android generation.
4. The Build 13 APK compiled and was published successfully. The current Build 14 source adds the read-only discrepancy report and will be built by the next UI commit.
5. End-to-end Android device verification remains necessary; this session did not run the app on a physical handset.

## Signing note
The GitHub Actions debug signing secret `ANDROID_DEBUG_KEYSTORE_BASE64` is not configured. A build may use a new debug key and may not update an earlier installation. Removing the old app may be necessary once; server-side data stays in Supabase but local token/guest cart data may be cleared.
