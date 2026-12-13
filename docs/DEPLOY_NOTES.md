# KindMate — Vercel Deployment, Assets & Rollback Notes

## 1. Environment Variables & Vercel Build Behavior
- Vite inlines `VITE_*` variables into the static client bundle **at build time**—changing `VITE_GOOGLE_MAPS_API_KEY` in Vercel does **not** take effect until you redeploy.
- Scope `VITE_GOOGLE_MAPS_API_KEY` separately in **Vercel -> Project Settings -> Environment Variables**:
  - **Production**: Use your Production Google Cloud key (restricted to `https://<your-domain>/*` and production `.vercel.app`).
  - **Preview / Development**: Use your Preview Google Cloud key (restricted to preview `.vercel.app/*` and `http://localhost:3000/*`).
- After editing variables, trigger **Deployments -> Redeploy** (uncheck build cache when rotating keys).

## 2. Optional Static Assets Before Production Launch
KindMate renders crisp inline SVGs until raster assets are added, and includes `public/icons/icon.svg`. Add the following raster assets before going live for optimal social cards and home-screen install support:
- `public/assets/plumbing.webp` & `public/assets/electrical.webp` (`<= 100 KB` each, `480x300` / 16:10 aspect ratio).
- `public/icons/icon-192.png` (`192x192`) & `public/icons/icon-512.png` (`512x512` maskable) — generate from `public/assets/aistudio/Logo_without_background_4a57a5d8.png`.
- `public/assets/og-card.png` (`1200x630`) — referenced by `og:image` and `twitter:image` in `index.html`.
- *(Optional videos)* See `docs/VIDEO_GUIDE.md` before setting `CONFIG.FX_VIDEO_ENABLED = true` or `CONFIG.FX_EXPLAINER_SRC`.

## 3. Verifying Vercel Headers & CSP (`curl -I`)
After deploying to Vercel, run header verification against your live HTTPS URL:
```bash
curl -sI https://<your-domain>/ | grep -iE 'content-security-policy|strict-transport-security|x-frame-options|x-content-type-options|permissions-policy|cache-control'
curl -sI https://<your-domain>/sw.js | grep -i 'cache-control'
```
Expected results:
- `/` returns `Cache-Control: no-cache, max-age=0, must-revalidate` plus `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Permissions-Policy`.
- `/sw.js` returns `Cache-Control: no-cache, max-age=0, must-revalidate`.
- `/assets/*` and `/icons/*` return `Cache-Control: public, max-age=31536000, immutable`.

## 4. Clearing a Stale Service Worker During Testing
- Current Service Worker cache key is `kindmate-v3` (`public/sw.js`).
- If old assets appear during QA:
  1. Open Chrome DevTools -> **Application -> Service Workers**, check **Update on reload**, or click **Unregister**.
  2. Click **Storage -> Clear site data** and hard-refresh (`Ctrl+Shift+R` / `Cmd+Shift+R`).
- On customer devices, `public/sw.js` + `src/main.ts` automatically detect new SW versions and show an **"Update available"** toast/reload action.

## 5. Testing Maps Diagnostics (`?mapdebug=1`)
Append `?mapdebug=1` to the site URL (e.g., `https://<your-domain>/?mapdebug=1` or `https://<your-domain>/?mapdebug=1#/book/plumbing`) to reveal a non-secret diagnostic card under the map showing:
- Whether `VITE_GOOGLE_MAPS_API_KEY` was baked in (last 4 characters only),
- Exact browser origin and expected Google Cloud HTTP referrer pattern,
- Loader state (`idle`, `loading`, `loaded`, `error`, `timeout`, `offline`, `nokey`),
- Decoded Maps errors (`RefererNotAllowedMapError`, `BillingNotEnabledMapError`, `ApiNotActivatedMapError`, etc.) and any CSP violations.

## 6. Rollback Procedure
- **Frontend (Vercel)**: In Vercel **Deployments**, click `...` on the last known-good deployment and choose **Instant Rollback** (or revert the Git commit on `main`).
- **Backend (Google Apps Script)**: In Apps Script **Deploy -> Manage deployments -> Edit**, select the previous stable Version number and click **Deploy**. Do **not** create a new deployment URL unless intentionally migrating `CONFIG.APPS_SCRIPT_URL`.
- **Emergency Pause**: Set `bookings_open = FALSE` in the Google Sheet `Config` tab; the UI immediately stops form submissions and surfaces Call & WhatsApp buttons.
