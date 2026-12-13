# KindMate — Setup, Deployment & Operations Guide

KindMate is a mobile-first, bilingual (English & Tamil) Progressive Web App (PWA) for managed home-service requests in Vaniyambadi, Tamil Nadu. The frontend is built with TypeScript + Vite and deployed on **Vercel**; submissions are processed by a **standalone Google Apps Script** backend storing records in **Google Sheets** and restricted **Google Drive** folders, with **Telegram** team alerts.

---

## Documentation Index
- **`docs/SPEC.md`** — Canonical functional specification, field validation rules, coordinate rules, API JSON schema, and Sheet/Drive structure.
- **`docs/ARCHITECTURE.md`** — Frontend modules, state machine, dual-purpose Maps loader, service worker caching, and backend data pipeline.
- **`docs/SECURITY.md`** — Threat model, unauthenticated endpoint caveats, formula/file hardening, Turnstile switch-on guide, and key rotation.
- **`docs/DEPLOY_NOTES.md`** — Vercel environment variables, asset generation, `curl -I` CSP verification, `?mapdebug=1` diagnostics, and rollback steps.
- **`docs/DASHBOARD_CHECKLIST.md`** — Exact click-by-click setup steps in Google Cloud Console, Vercel, Apps Script, Google Drive, and GitHub.
- **`TESTING.md`** — Pre-launch manual QA matrix + browser smoke tests (`/tests/smoke.html`) + Apps Script `selfTest()`.

---

## Quick Start & Deployment Summary

1. **Provision Google Apps Script Backend**:
   - Follow **`docs/DASHBOARD_CHECKLIST.md` Section 3** to create the standalone Apps Script project (`backend/Code.gs` + `backend/appsscript.json`), run `setup()`, configure `TELEGRAM_TOKEN` and `TELEGRAM_CHAT_ID` in Script Properties, run `selfTest()`, and deploy as Web App (`/exec`).
2. **Provision Google Maps Keys & Vercel**:
   - Follow **`docs/DASHBOARD_CHECKLIST.md` Sections 1–2** to create separate referrer-restricted Production and Preview `Maps JavaScript API` keys and set `VITE_GOOGLE_MAPS_API_KEY` in Vercel (then redeploy so Vite bakes the key).
3. **Update Business Details in `src/config.ts`**:
   - Set `APPS_SCRIPT_URL`, `WHATSAPP_NUMBER`, `CALL_NUMBER`, `GRIEVANCE`, verify `SERVICE_AREA_CENTER`, and once legal text is reviewed set `SHOW_DRAFT_LEGAL_BANNER: false`.
4. **Add Production Images & Icons**:
   - Add `public/assets/plumbing.webp`, `public/assets/electrical.webp`, `public/assets/og-card.png` (`1200x630`), `public/icons/icon-192.png`, and `public/icons/icon-512.png` (see `docs/DEPLOY_NOTES.md`).
5. **Proofread Tamil Copy**:
   - Review all `TA_STRINGS` entries (especially `[REVIEW TA]` items) in `src/i18n.ts` with a native Tamil speaker.
6. **Build & Verify Locally**:
   ```bash
   npm install
   npm run lint
   npm run build
   ```
   Open `/tests/smoke.html` in a browser to confirm all 6 validation suites pass, and test `?mapdebug=1` if troubleshooting Google Maps referrers.

---

## Managing Bookings in Google Sheets
- **Bookings tab**: All requests arrive with `Status = NEW` and columns matched by header name (`Latitude`, `Longitude`, `Maps Link`, `Photo Folder`, `Photo Status`, etc.). Use the Status dropdown to update workflow progress (`Activity` tab logs every change automatically).
- **Services tab**: Add active categories here and in `src/services.ts`.
- **Config tab**: Toggle `bookings_open = FALSE` as an immediate kill switch to pause submissions without a code deploy.
- **Retention & Backups**: Weekly automated backups copy to `Backups/` (newest 8 kept). Run `purgeOldData(true)` (dry run) or `purgeOldData(false)` manually from Apps Script to enforce retention limits.
