# Prioritize — Multi-Platform Packaging Map

Prioritize ships from one shared React + TypeScript application core (`src/`) and one API backend (`server/`), distributed across five distinct platform channels:

| Folder | Surface / Distribution | Current Status | Entry / Wrapper |
| --- | --- | --- | --- |
| `platforms/website/` | Public Marketing Website (`https://<domain>/`) | **Live** | `src/features/website/` + `index.html` |
| `platforms/pwa/` | Installable Web App & Mobile/Chrome PWA (`/app`) | **Live** | `vite.config.ts` (`VitePWA`) + `public/` |
| `platforms/android/` | Native Android App (Google Play Store) | **Allocated (Future)** | Capacitor Android / TWA wrapping `dist/` |
| `platforms/ios/` | Native iOS App (Apple App Store) | **Allocated (Future)** | Capacitor iOS wrapping `dist/` |
| `platforms/desktop/` | Standalone Desktop App (macOS & Windows) | **Allocated (Future)** | Tauri / Electron wrapping `dist/` |

## Guiding Principle
- **Zero code duplication**: Business logic (`src/domain/`), UI screens (`src/components/`, `src/features/`), and API routes (`server/`) stay shared.
- **Additive packaging only**: Native wrappers in `android/`, `ios/`, and `desktop/` consume the compiled `dist/` web build so every feature ships everywhere at once.
