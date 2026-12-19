# Floot source snapshot

This folder preserves an incremental, point-in-time archive of selected UI, authentication, storefront, product-review, review-moderation, endpoint, helper and schema source files from the canonical Floot project.

**Latest archive synchronization:** 2026-12-19  
**Canonical project:** Floot project `5d879402-35d5-49a8-bf64-e6edace81764`  
**Canonical web app:** https://souq-style.floot.app  
**Android repository:** https://github.com/Abomoh2027/SouqStyle-Android

## Important architecture boundary

These files are a reference/export snapshot, not a standalone React application and not part of the Capacitor APK build. They import the wider Floot component, helper and endpoint system.

The standalone Android client is built from the repository's root `www/` directory and connects to the existing Supabase project through the separately maintained `supabase/functions/anqah-api/` service. Copying files into this archive does not change the Android interface, Supabase deployment, or an already released APK.

Use this folder to review and compare selected Floot source changes. Do not copy its React files into `www/` or change the Android runtime architecture without a deliberate adaptation and separate testing.

## Newly archived in this synchronization

The 2026-12-19 update adds the customer product-review interface with photo attachments and review reports, server endpoints and schemas for photo upload/reporting, marketplace review reads, review parsing and tests, and the administrator review moderation page. The shared administrator page and schema helper were refreshed to match the latest Floot source.

The complete archived path list and the synchronization date are recorded in [manifest.json](./manifest.json). Floot remains the source of truth for this archive.
