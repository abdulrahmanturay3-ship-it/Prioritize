# Prioritize — Future Android App (Google Play Store)

## Status
Allocated for future Google Play Store release. Today Android users install Prioritize directly as a PWA from Chrome.

## Packaging Options
1. **Capacitor Android (Recommended for native alarms & haptics)** — Wraps the compiled `dist/` bundle using `capacitor.config.template.json` in this folder.
2. **Trusted Web Activity (TWA / Bubblewrap)** — Lightweight Play Store wrapper pointing directly to the hosted HTTPS PWA (`/.well-known/assetlinks.json`).

## Pre-Release Checklist (When Ready)
- [ ] Register Play Console app ID: `app.prioritize.android`
- [ ] Generate upload keystore and configure `/.well-known/assetlinks.json` (if using TWA)
- [ ] Add Android notification channel icons & native alarm permissions
- [ ] Verify Google Sign-In SHA-1 / SHA-256 fingerprints in Firebase Console
- [ ] Run end-to-end tests on Android 12–15 before submitting AAB
