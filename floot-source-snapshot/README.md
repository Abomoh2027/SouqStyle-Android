# Floot source snapshot

This folder preserves a point-in-time copy of the updated UI and authentication files from the connected Floot project.

**Important:** these files are a reference/export snapshot, not a standalone React app and not part of the Capacitor APK build. They import the wider Floot component, helper and endpoint system, which remains in the Floot project. The live Android wrapper loads the published website via `server.url`; do not copy this folder into `www/` or change the remote URL to this folder.

Use this snapshot to review, diff and archive the bilingual UI and authentication-flow changes. For runtime changes, edit and test the canonical Floot project, then publish the website. Read [the Android UI sync contract](../docs/ANDROID-UI-SYNC.md) before changing the native shell.
