# KindMate — System Architecture

## Overview
KindMate is a lightweight, mobile-first TypeScript SPA bundled with Vite, hosted as static files on **Vercel**, backed by a **standalone Google Apps Script** Web App (`/exec`) writing to **Google Sheets** and private **Google Drive** folders, with **Telegram Bot API** (and optional **Gmail**) dispatch alerts.

```
+-------------------------------+       HTTPS POST (text/plain)       +----------------------------------+
| Customer Browser / PWA        | ----------------------------------> | Google Apps Script Web App       |
| (Vercel static hosting)       |                                     | (backend/Code.gs)                |
|                               | <---------------------------------- |  - Validation & India coords     |
|  - Hash Router (#/, #/book/*) |       JSON { ok, bookingId }        |  - LockService + Idempotency     |
|  - Dual-purpose Google Maps   |                                     |  - Formula sanitization          |
|    (Home area + Form picker)  |                                     +----+-------------+---------------+
|  - EXIF-stripped JPEG resize  |                                          |             |
|  - Safe storage + SW v3       |                                          v             v
+---------------+---------------+                                +-------------+   +--------------------+
                | On-demand Maps JS                              | Google      |   | Private Google     |
                v                                                | Sheets      |   | Drive Folder       |
+-------------------------------+                                | (6 tabs)    |   | - details.json     |
| Google Maps Platform          |                                +-------------+   | - compressed JPEGs |
| (viewport Intersection / tap) |                                          |       +--------------------+
+-------------------------------+                                          v
                                                                 +---------------------+
                                                                 | Telegram Bot / Mail |
                                                                 | (PII-free alerts)   |
                                                                 +---------------------+
```

## Frontend Modules (`src/`)
- `src/main.ts` — Bootstraps storage-backed theme/language, installs global `error` and `unhandledrejection` handlers (rendering a localized reload/call/WhatsApp fallback card on fatal errors), initializes the router, and registers `public/sw.js`.
- `src/app.ts` — Pure DOM builder (using safe `document.createElement` + `textContent`; zero `innerHTML`) with hash routing (`#/`, `#/book/plumbing`, `#/book/electrical`, `#/done`, `#/privacy`, `#/terms`), cleanup lifecycle (`activeRouteCleanup`), formal booking form state machine (`idle -> editing -> submitting -> success | error`), quota banner listener (`gmp-quota-exceeded`), and Section 3 interactive location picker integration.
- `src/map.ts` — Lazy-loads `@googlemaps/js-api-loader` (`maps`, `marker`, `core`, and `places` only when `CONFIG.MAP_SEARCH_ENABLED` is `true`) with `<link rel="preconnect">`, strict 10-second timeout, `ResizeObserver` + `visibilitychange` handling, `?mapdebug=1` diagnostics panel, and automatic fallback UI when offline, unconfigured, timed out, or blocked.
- `src/validation.ts` — Client-side mirror of backend rules: Indian mobile normalization, IST (`Asia/Kolkata`) date bounds (`0..60` days), India coordinate bounds (`lat 6..37`, `lng 68..98`, 6-decimal rounding, both-or-neither), Haversine service radius check (`15 km`), Google Maps HTTPS allow-list, and Sheet formula sanitizer.
- `src/photo.ts` — Validates file type/size (`<= 15 MB`), decodes images via browser canvas to strip EXIF/GPS metadata and downscale to `<= 1280px` JPEG (`<= 400 KB`), max 3 photos kept in memory only.
- `src/api.ts` — Sends `POST` with `Content-Type: text/plain;charset=utf-8` (skipping CORS preflight against Apps Script), attaches persistent session `idempotencyKey`, enforces `60s` `AbortController` timeout, and auto-retries transient `ERROR` responses once after 3 seconds.
- `src/storage.ts` — Safe wrappers around `localStorage` and `sessionStorage` with automatic in-memory `Map` fallback for restricted WebViews or Private Browsing.
- `src/i18n.ts` & `src/config.ts` & `src/services.ts` & `src/icons.ts` — Bilingual dictionary (`en` / `ta`), central flags/placeholders, service definitions, and inline SVG icon factories.

## Progressive Motion & Service Worker (`public/`)
- `public/fx.css` & `public/fx.js` — Layered 3D depth, scroll reveals, tactile hover sheen, confetti celebration, and tiering (`full` / `lite` / `off`) guarded by `data-fx`, `prefers-reduced-motion`, Save-Data, slow connections, and an idle FPS probe.
- `public/sw.js` (`kindmate-v3`) — Precaches the offline shell including `offline.html` and `404.html`; uses network-first for HTML navigations and cache-first for static assets; explicitly ignores `POST` requests, Google Apps Script, Google Maps, Cloudflare Turnstile, and `.mp4`/`.webm` media.
