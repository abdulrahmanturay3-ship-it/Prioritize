# Prioritize — Web App & Progressive Web App (`/app`)

## Purpose
Primary live application for desktop Chrome users and installable mobile PWA users on Android and iOS today.

## Current Source Mapping (Shared Core)
- App entry & shell: `src/App.tsx`, `src/components/AppShell.tsx`
- PWA manifest & offline service worker: `vite.config.ts` (`VitePWA` + Workbox)
- App icons & store screenshots: `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png`, `public/apple-touch-icon.png`, `public/screenshots/`
- Install prompt UX: `src/hooks/usePWAInstall.ts`, `src/components/InstallPrioritizeModal.tsx`

## Active Capabilities
- Instant standalone window mode (`display: "standalone"`)
- Offline asset caching & resilient local preview fallback
- App launcher shortcuts (`Add Task`, `Calendar`, `Dashboard`)
