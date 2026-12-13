# KindMate — Verification & Testing Plan

Run the automated smoke test suites and complete every manual verification case before production launch.

## Automated & Built-In Smoke Checks
1. **Browser Validation Smoke Tests**: Open `/tests/smoke.html` (e.g. `https://<your-vercel-url>/tests/smoke.html` or `http://localhost:3000/tests/smoke.html`) and verify **6 / 6 smoke test suites pass**.
2. **Backend Apps Script Self-Test**: In the Apps Script editor, select `selfTest` from the function dropdown, click **Run**, and confirm **Execution log** outputs `selfTest: ALL PASSED`.

---

## Pre-Launch Manual Test Matrix

| # | Category | Test Case | Expected Result | Pass / Fail |
|---|---|---|---|---|
| 1 | Validation | Submit empty form | Error summary (`aria-live`) lists invalid fields with focus jumps; inline errors show icon + message. | |
| 2 | Validation | Name `A`, 61 chars, `Karthik123`, vs Tamil `கார்த்திக்` | `A`, 61 chars, digits rejected; valid Tamil & English names accepted. | |
| 3 | Validation | Mobile: `1234567890`, `9999999999`, `5123456789`, `09876543210`, `+91 98765 43210` | Invalid formats rejected; `09876543210` and `+91 98765 43210` normalize to `+919876543210` plain text in Sheet. | |
| 4 | Validation | Alt Mobile equal to Primary Mobile | Rejected with specific bilingual error message. | |
| 5 | Validation | Problem `< 10` chars; `> 1000` chars; tap urgent problem chip | `< 10` rejected; urgent chip sets Urgent = Yes and preselects today's IST date. | |
| 6 | Validation | City changed from `Vaniyambadi` to `Ambur` | Non-blocking soft note appears; booking submission still permitted. | |
| 7 | Validation | Maps Link: `http://google.com/maps`, `https://evil.com`, `https://maps.app.goo.gl/xyz` | Only `https://` allow-listed Google Maps domains accepted. | |
| 8 | Validation | Date: yesterday; `today + 61`; `today + 60`; invalid `2026-02-30` | Past dates, `> 60` days, and invalid dates rejected on both client and `Code.gs` (IST `Asia/Kolkata`). | |
| 9 | Home Map | Scroll to `#service-area-map` (offline, online, no key, `?mapdebug=1`) | Lazy loads only near viewport (never at first paint); shows Vaniyambadi circle (~15 km) + pin; `"Open in Google Maps"` works; offline/error shows fallback; `?mapdebug=1` shows origin & key last-4. | |
| 10 | Picker Map | Tap map in Section 3, drag pin, tap outside 15 km, tap **Use my current location**, tap **Clear pin** | Never triggers geolocation without explicit tap; updates `draft.lat`/`lng` & Maps Link cleanly; shows outside-radius soft note if > 15 km; clears pin cleanly; disposes on route leave. | |
| 11 | Backend Data | Submit booking with pin & 0 photos vs 2 photos | Row writes `Latitude`, `Longitude`, auto-filled `Maps Link`, and `Photo Status`; private `<BookingID>` Drive folder contains `details.json` (+ JPEGs if uploaded). | |
| 12 | Security | Honeypot (`website` filled via DevTools) | Returns `ok: true` decoy `KM-YYYY-00000`; nothing saved in Sheet or Drive. | |
| 13 | Resilience | Double-tap `BOOK SERVICE`; network timeout retry | Button disables with spinner on first tap; auto-retry + manual Retry reuse same `idempotencyKey`; single Sheet row created. | |
| 14 | Offline & SW | Disconnect network, reload app, navigate to uncached page | Offline banner appears; submit button disables; Home/Legal work from `kindmate-v3` cache; uncached path shows `offline.html`; `/missing` on Vercel serves `404.html`. | |
| 15 | Photos | `> 15 MB` file; 4 photos at once; non-image renamed `.jpg`; EXIF portrait photo | Oversize rejected before decode; capped at 3; magic bytes checked; EXIF/GPS stripped & resized `<= 1280px` JPEG `<= 400 KB`. | |
| 16 | Security | Formula injection (`=CMD()`, `+1+1`, `@SUM`) in Name/Problem/Notes | Prefixed with `'` in Google Sheet; never executes formula. | |
| 17 | Operations | Set `bookings_open = FALSE` in Sheet `Config` | Backend returns `CLOSED`; UI shows Call & WhatsApp buttons cleanly. | |
| 18 | Alerts | Break `TELEGRAM_TOKEN`, submit booking, fix token, run `retryFailed()` | Booking remains saved (`Team Alert Status = FAILED`, logged in `Logs`); `retryFailed()` delivers PII-free alert and updates to `SENT`. | |
| 19 | Devices & Zoom | Check `280px`, `320px`, `360px`, `390px`, `768px`, `1280px`, `1920px` & 200% zoom in EN + தமிழ் | Zero horizontal overflow (`scrollWidth <= innerWidth`), `>= 48px` tap targets, clean Tamil glyph wrapping. | |
| 20 | Security Headers | Run `curl -sI` on deployed Vercel URL & check CSP violation logs | Strict CSP, HSTS, `X-Frame-Options: DENY`, `Permissions-Policy`, `no-cache` on `/sw.js` & `/`, immutable on `/assets/*`. | |
| 21 | Motion Tiers | Set `Effects: Reduced` in footer, reload; toggle `prefers-reduced-motion` | `html[data-fx="off"]` persists across reload via `safeLocalSet`; Private Browsing falls back safely without uncaught errors. | |
