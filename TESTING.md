# KindMate — Verification & Testing Plan

Run through every scenario below before launch and mark Pass / Fail.

| # | Category | Test Case | Expected Result | Pass / Fail |
|---|----------|-----------|-----------------|-------------|
| 1 | Validation | Submit empty form | Error summary (`aria-live`) appears at top with clickable field links; focus moves to first invalid field; inline errors appear with icon + text. | |
| 2 | Validation | Full Name with 1 char, 61 chars, or numbers (`Karthik123`); Tamil name (`கார்த்திக்`) | 1 char / 61 chars / digits rejected; valid Tamil & English names accepted. | |
| 3 | Validation | Mobile: `1234567890`, `9999999999`, `5123456789`, `09876543210`, `+91 98765 43210` | `1234567890`, `9999999999`, `5123456789` rejected; `09876543210` and `+91 98765 43210` accepted and stored as `+91...` plain text in Sheet. | |
| 4 | Validation | Alt Mobile identical to Primary Mobile | Rejected with specific bilingual error message. | |
| 5 | Validation | Problem < 10 chars; > 1000 chars; tap problem chips | < 10 chars rejected; live counter updates; tapping chips appends text; tapping "Sparks or burning smell" marks Urgent = Yes and preselects today's date. | |
| 6 | Validation | City changed from `Vaniyambadi` to `Ambur` | Soft non-blocking warning note shown; form submission still allowed. | |
| 7 | Validation | Maps Link: `http://google.com/maps`, `https://evil.com`, `https://maps.app.goo.gl/xyz` | Only `https://` URLs on `google.com/maps`, `maps.app.goo.gl`, or `goo.gl/maps` accepted. | |
| 8 | Validation | Date: yesterday; today + 61 days; today | Past dates and > 60 days rejected in both UI and backend (IST `Asia/Kolkata`). | |
| 9 | Security | Honeypot (`website` field filled via DevTools) | Returns `ok: true` with decoy ID `KM-YYYY-00000`; nothing saved in Sheet or Drive. | |
| 10 | Resilience | Double-tap `BOOK SERVICE` rapidly | Button disables on first tap, shows spinner & `Sending...`; only one request sent. | |
| 11 | Resilience | Refresh browser mid-form | Draft fields restore from `sessionStorage`; photos and consent checkbox are NOT persisted. | |
| 12 | Resilience | Simulate slow network / timeout then Retry | Client auto-retries once after 3s with same `idempotencyKey`; manual Retry reuses same `idempotencyKey`; Sheet contains **exactly one** booking. | |
| 13 | Offline | Turn off network and load app / navigate | Offline banner appears; submit button disables; Home and Legal pages still load; navigating to uncached route shows `offline.html`. | |
| 14 | Photos | File > 15 MB | Rejected before canvas decode with clear size error. | |
| 15 | Photos | Undecodable file (e.g. corrupt or unsupported HEIC) or non-image renamed `.jpg` | Frontend shows "Please choose a JPG or PNG photo"; backend rejects invalid magic bytes (`INVALID`). | |
| 16 | Photos | Select 4 photos at once | Capped at 3 photos with clear limit error message. | |
| 17 | Photos | Portrait phone photo with EXIF rotation & GPS | Resized `<= 1280px`, compressed `<= 400 KB`, orientation upright, EXIF/GPS stripped after canvas re-encode. | |
| 18 | Idempotency | Submit identical mobile + service + preferred date within 10 minutes | Backend returns `ok: true, duplicate: true` with the existing Booking ID; no duplicate row created. | |
| 19 | Concurrency | Send 2 simultaneous POST requests | `LockService` serializes ID generation; both get distinct sequential IDs (`KM-YYYY-00001`, `KM-YYYY-00002`). | |
| 20 | Security | Formula injection text (`=CMD\|' /C calc'!A0`, `+1+1`, `@SUM(A1)`) in Name/Problem/Notes | Prefixed with `'` in Google Sheet so formulas never execute; Mobile column stored as `'@'` plain text. | |
| 21 | Operations | Kill switch: set `bookings_open = FALSE` in Config sheet | Backend returns `CLOSED`; UI shows closed banner with Call & WhatsApp buttons. | |
| 22 | Alerts | Break `TELEGRAM_TOKEN`, submit booking, then fix token & run `retryFailed()` | Booking stays saved (`Team Alert Status = FAILED`, logged in `Logs`); `retryFailed()` sends alert and updates status to `SENT`. | |
| 23 | Operations | Sort or filter `Bookings` sheet, or reorder columns, while a booking arrives | Row writes to correct columns by header name; photo/alert updates locate row by `TextFinder(bookingId)` safely. | |
| 24 | Access Control | Open Sheet URL & Drive photo folder from signed-out / non-team Google account | Access denied; Apps Script source not visible to Sheet editors. | |
| 25 | i18n & Theme | Switch `EN \| தமிழ்` and Light / Dark mode across all routes | All copy updates, `<html lang>` updates, Tamil text does not clip, theme persists across reload without flash. | |
| 26 | Devices | Test at `360x640` on Android Chrome, iPhone Safari, and Desktop | Zero horizontal scroll, `>= 48px` tap targets, sticky mobile CTA hides when keyboard opens. | |
| 27 | PWA | Visit service page then Home on Android & iPhone; test SW update | Android shows Install banner (14-day dismiss remembered); iPhone shows Share/Add-to-Home sheet; SW update prompts `Update available`. | |
| 28 | Performance | Run mobile Lighthouse on deployed HTTPS URL | Performance >= 90, Accessibility >= 95, Best Practices >= 95; initial JS < 60 KB, CSS < 30 KB; zero extra network requests before first paint. | |
| 29 | Motion Tiers | Set `Effects: Reduced` in footer (`kindmate-fx`), reload app; inspect `html[data-fx]` | `data-fx="off"`, marquee static, confetti/tilt/parallax disabled, choice persists across reload. | |
| 30 | Reduced Motion & Save-Data | Enable OS `prefers-reduced-motion: reduce` and Chrome DevTools `Save-Data` / `3G` throttling | Auto-downgrades to `off` / `lite`; no autoplaying video; all content remains legible at `opacity: 1`. | |
| 31 | iPhone Low Power Mode | Open Home on iPhone in Low Power Mode with `FX_VIDEO_ENABLED: true` | Autoplay rejection caught cleanly; poster frame remains visible with zero broken video icon. | |
| 32 | Mobile Viewports | Test `280x653`, `320x568`, `360x640`, `360x800`, `375x667`, `390x844`, `412x915`, `430x932` | Zero horizontal overflow (`scrollWidth <= innerWidth`), tap targets `>= 48px`, `<= 360px` simplifies isometric plates. | |
| 33 | Tablet/Landscape/Desktop | Test `568x320`, `640x360`, `768x1024`, `844x390`, `1024x768`, `1280x800`, `1440x900`, `1920x1080` | Low-height `<600px` / phone landscape hides clay cluster & floor grid cleanly; desktop fine-pointer tilts service cards gently. | |
| 34 | Form & Keyboard | Open `#/book/plumbing` on phone, tap inputs, trigger invalid blur & valid blur, double-submit | Zero parallax/floating distractors on form; sticky CTA steps aside when keyboard opens; inline valid SVG check & calm shake work; 3D spinner shows once. | |
| 35 | Tamil & Zoom | Switch to `தமிழ்`, zoom browser to 200%, verify hero, pill steps, marquee, confirmation stamp | Zero clipping, zero `letter-spacing`/uppercase distortion on Tamil glyphs, all pills/chips wrap cleanly. | |
| 36 | Theme ViewTransition | Toggle Light/Dark theme repeatedly mid-scroll / mid-animation | Smooth `<= 350ms` transition without flicker or stuck `.fx-active` class. | |
| 37 | Live Map & Pre-fill | Scroll to `#service-area-map` (lazy loads on scroll), tap a Vaniyambadi pin, tap `Book Plumbing here` | Map loads only after scroll/intersection; pin highlights; `#/book/plumbing` pre-fills `Area / Locality` cleanly; offline shows accessible fallback. | |
| 38 | Resilience (`fx.js` blocked) | Block `./fx.js` in DevTools Network panel and reload; run in older Android WebView (`no animation-timeline`) | Complete booking flow works 100% with zero JS errors; `IntersectionObserver` `.fx-in` fallback reveals sections. | |
| 39 | Performance Profile | Chrome DevTools `6x CPU slowdown` + `Slow 4G`; test on physical 3–4 GB budget Android phone | Idle frame probe downgrades slow frame averages to `lite`; zero off-screen animations run while scrolling/hidden. | |

## Effects & Performance Sign-Off Checklist
- [ ] First paint triggers zero Google Maps or video network requests before scroll/idle.
- [ ] `fx.css` (`<= 12 KB` gzipped) and `fx.js` (`<= 12 KB` gzipped) within budget.
- [ ] Single confetti burst on `#/done` removes all 24 DOM nodes after 2.5s and does not repeat on reload.
- [ ] `backend/Code.gs` untouched; booking ID generation, sheet writes, and WhatsApp prefill verified.

