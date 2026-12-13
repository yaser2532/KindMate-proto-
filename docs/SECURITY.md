# KindMate — Security, Privacy & Threat Model

## Architecture Boundaries & Honest Limitations
KindMate deliberately operates with zero customer logins so homeowners in Vaniyambadi can request help immediately. That introduces one explicit, documented boundary:
- **Unauthenticated Public `POST /exec` Endpoint**: Anyone on the internet can discover `CONFIG.APPS_SCRIPT_URL` in client JS and send crafted HTTP `POST` requests. Server-side field validation rejects malformed inputs, honeypot traps silent bots, and `CacheService` rate limits slow floods—**but an unauthenticated endpoint cannot prevent determined automated spam by itself** unless Cloudflare Turnstile is enabled.

## Implemented Controls
1. **No Secrets in Frontend or Git**:
   - `TELEGRAM_TOKEN`, `TELEGRAM_CHAT_ID`, `TURNSTILE_SECRET`, `SHEET_ID`, and folder IDs live strictly inside Google Apps Script **Script Properties**.
   - `VITE_GOOGLE_MAPS_API_KEY` is public-by-design (required by Google Maps JS in browser) and MUST be restricted by exact HTTPS origin referrers + **Maps JavaScript API** only in Google Cloud Console. `?mapdebug=1` exposes only the last 4 characters (`••••XXXX`).
2. **XSS & Injection Defense**:
   - All frontend views build DOM nodes programmatically (`createElement` + `textContent`) with zero `innerHTML`, `eval()`, or inline event handlers.
   - `vercel.json` enforces strict HTTP security headers (`Content-Security-Policy` with `script-src 'self'` + Maps + Turnstile, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy: geolocation=(self), ...`, `Strict-Transport-Security`).
3. **Spreadsheet Formula-Injection & Type Confusion**:
   - Every text cell in both `src/validation.ts` (`sanitizeCellForSheet`) and `backend/Code.gs` (`sanitizeForSheet_`) prefixes values starting with `=`, `+`, `-`, `@` with `'`.
   - Phone columns (`Mobile`, `Alt Mobile`) are formatted as plain text (`@`) so `+91...` is never parsed as arithmetic.
4. **File Upload Hardening**:
   - Client re-encodes selected photos through HTML5 Canvas (`image/jpeg`) to strip EXIF metadata (camera serial, GPS tags, rotation) before upload.
   - Backend validates decoded size (`<= 1.5 MB`) and raw magic bytes (`JPEG`, `PNG`, `WEBP` only), ignoring user filenames and writing fixed `photo_N.jpg` files inside restricted Drive folders.
5. **PII Minimization & Alerts**:
   - Telegram alerts and fallback emails contain Booking ID, Service, Urgent flag, Area/City, Date, and Slot—**never** customer phone numbers, house/street addresses, GPS coordinates, or Drive folder URLs.
   - `navigator.geolocation` is **never** called automatically; it fires only when the user taps **"Use my current location"** in the Booking Form.
6. **Abuse Prevention & Kill Switch**:
   - Server enforces per-mobile hourly rate limits (`rate_per_mobile_per_hour = 5`), global per-minute throttle (`rate_global_per_minute = 60`), 10-minute duplicate booking protection, honeypot field (`website`), and optional Cloudflare Turnstile verification (`TURNSTILE_SITE_KEY` + `turnstile_enabled = TRUE`).
   - Setting `bookings_open = FALSE` in the Sheet `Config` tab stops new submissions cleanly without redeploying code.

## When to Enable Cloudflare Turnstile
Activate Turnstile immediately if the `Bookings` sheet or `Logs` tab shows repeated automated/spam submissions (`RATE_LIMIT`, repetitive junk descriptions, or dummy numbers bypassing the honeypot). Configure `TURNSTILE_SITE_KEY` in `src/config.ts`, set `TURNSTILE_SECRET` in Apps Script Properties, and flip `turnstile_enabled = TRUE` in the `Config` sheet.

## Key Rotation & Incident Response
- **Maps API Key Exposed / Quota Spike**: Create a new HTTP-referrer-restricted key in Google Cloud Console -> update `VITE_GOOGLE_MAPS_API_KEY` in Vercel -> redeploy Vercel with build cache cleared -> delete the old key in Google Cloud Console.
- **Spam Burst**: Flip `bookings_open = FALSE` in the `Config` sheet immediately -> review `Logs` tab -> enable Turnstile -> restore `bookings_open = TRUE`.
- **Telegram Token Leak**: Revoke token via `@BotFather` (`/revoke`), update `TELEGRAM_TOKEN` in Apps Script Script Properties.
- **Data Retention (`retention_photo_days = 90`, `retention_data_days = 365`)**: Periodically run `purgeOldData(true)` (dry-run log) followed by `purgeOldData(false)` from the Apps Script editor to trash expired photo folders and anonymize old PII columns (including `Latitude`, `Longitude`, and `Maps Link`) per Indian DPDP minimization practices.
