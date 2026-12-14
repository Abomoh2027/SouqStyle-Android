# Android UI sync contract / عقد مزامنة واجهات Android

## Source of truth
- Floot project: `5d879402-35d5-49a8-bf64-e6edace81764`
- Published UI: `https://souq-style.floot.app`
- Android shell: Capacitor 7, app ID `com.souqstyle.marketplace`
- Runtime URL: `capacitor.config.json -> server.url`

## Locale contract
- Supported locales: `ar`, `en`.
- Default locale: `ar`.
- Persistent key: `souq-style-language`.
- Arabic document direction: `rtl`.
- English document direction: `ltr`.
- Floot helper: `helpers/useAppLanguage.tsx` in the Floot project; archived copy: `floot-source-snapshot/helpers/useAppLanguage.tsx`.
- The Android WebView loads the published website on its own origin, so the locale preference persists in that origin's WebView local storage.

## Updated UI areas
The snapshot includes the latest Floot source files for:
- Shared locale preference and the account hub.
- Shared sign-in, registration, password-reset request and password-recovery forms.
- Storefront, sign-in, buyer orders and checkout.
- Workspace, notifications, saved products, offers and store pages.
- Seller offers, staff permissions and inventory.
- Admin account controls, store/product moderation, customer access, privileged roles, finance and reports.
- The password recovery page and shared authentication components are archived under `floot-source-snapshot/`.

## How updates reach Android
1. Edit and verify UI source in Floot.
2. Run the Floot typecheck and preview checks.
3. Publish the updated web application from Floot.
4. Reopen the Android app while online; its remote WebView loads the published UI.
5. Rebuild the APK only when the native wrapper, Capacitor configuration, app icon or native Android assets change.

## Snapshot warning
Files under `floot-source-snapshot/` are an archival diff/reference. Their imports refer to Floot's wider component, endpoint and helper system. They are not wired into the Capacitor build and are not a standalone build target. Do not copy them over the Android shell's `www/` directory or change `server.url` to a local page as a substitute for the Floot app.
