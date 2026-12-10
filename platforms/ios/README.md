# Prioritize — Future iOS App (Apple App Store)

## Status
Allocated for future Apple App Store release. Today iOS users install Prioritize directly via Safari -> Share -> Add to Home Screen.

## Recommended Packaging
- **Capacitor iOS** wrapping the compiled `dist/` web bundle with native WKWebView, safe-area inset support (`viewport-fit=cover` already enabled), APNs push notifications, and native haptics.

## Pre-Release Checklist (When Ready)
- [ ] Register Apple Developer Bundle ID: `app.prioritize.ios`
- [ ] Enable **Sign in with Apple** alongside Google & Email/Password (required by App Store Review Guideline 4.8 when offering third-party sign-in)
- [ ] Configure APNs key in Firebase Cloud Messaging for native iOS reminders
- [ ] Verify StoreKit / In-App Purchase compliance for Pro upgrades on iOS
- [ ] Test on iPhone SE, iPhone 16 Pro, and iPad in Xcode before TestFlight upload
