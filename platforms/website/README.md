# Prioritize — Marketing Website (`/`)

## Purpose
Public promotional landing page used to advertise Prioritize, demonstrate the interactive visual timeline, present the Founding Cohort access frame, and convert visitors into `/app`.

## Current Source Mapping (Shared Core)
- Surface router: `src/features/website/WebsiteSurface.tsx`
- Landing components: `src/components/website/`
- Interactive demo engine: `src/domain/websiteDemo.ts`
- Public SEO & social cards: `index.html`, `public/og-preview.jpg`

## Future Expansion
When ready to host the marketing site on a separate domain (e.g. `prioritize.app` while the web app runs on `app.prioritize.app`), this folder will hold the standalone landing build config and marketing assets without affecting the core app.
