# KindMate — Functional & Data Specification (Single Source of Truth)

## Product Scope (Phase 1 — Guest Managed Marketplace)
- **Service Area**: Vaniyambadi, Tamil Nadu (`12.6819, 78.6203`, `~15 km` highlight radius).
- **Available Categories**: `plumbing`, `electrical`.
- **Booking Model**: Every submission is a **request** (`Status = NEW`). KindMate never guarantees technician arrival, never assigns a named technician before confirmation, never quotes fixed prices on the website, and requires no customer accounts, logins, OTPs, emails, or online payments.

## Booking Form State Machine (`src/app.ts`)
- `idle` — Initial clean or restored session draft state.
- `editing` — Active user input, validation feedback, optional map pin picking.
- `submitting` — Submit button disabled with spinner while `submitBookingRequest()` awaits Apps Script (with 1 automatic 3s retry on transient `ERROR`).
- `success` — Navigates to `#/done`, clears draft and `idempotencyKey`, displays server-generated `KM-YYYY-NNNNN` reference and customer-initiated WhatsApp CTA.
- `error` — Preserves all entered data and photos; displays `CLOSED`, `BUSY`, `INVALID`, or network retry banner.

## Field Validation Rules (Enforced Both Client-Side & Server-Side)
| Field | Required | Rules |
|---|---|---|
| `fullName` | Yes | `2–60` chars, Unicode letters/spaces/`.`/`'`/`-` (supports Tamil & English) |
| `mobile` | Yes | Indian mobile `[6-9]\d{9}` after stripping `+91`/`91`/`0`, rejects 10 identical digits; stored as `+91XXXXXXXXXX` plain text (`@`) |
| `altMobile` | No | Same mobile rules if provided; must differ from normalized primary `mobile` |
| `service` | Yes | Must match an active ID in `Services` tab (`plumbing` or `electrical`) |
| `urgent` | Yes | Boolean (`Yes` / `No`); auto-set to `Yes` when urgent chip clicked |
| `problem` | Yes | `10–1000` chars |
| `notes` | No | `0–500` chars |
| `house` | Yes | `1–40` chars |
| `street` | Yes | `2–80` chars |
| `area` | Yes | `2–80` chars |
| `city` | Yes | `2–60` chars (defaults to `Vaniyambadi`; non-matching cities show non-blocking soft note) |
| `landmark` | No | `0–80` chars |
| `lat`, `lng` | No | Optional numeric pair; both-or-neither; India box `6 <= lat <= 37`, `68 <= lng <= 98`; rounded to 6 decimal places |
| `mapsLink` | No | Optional `0–300` chars; `https://` only on `google.com/maps`, `www.google.com/maps`, `maps.google.com`, `maps.app.goo.gl`, `goo.gl/maps`. Auto-filled from pin or synthesized by backend if `lat`/`lng` present |
| `date` | Yes | `YYYY-MM-DD`, valid calendar date in IST (`Asia/Kolkata`) from `today` to `today + 60` days |
| `slot` | Yes | `'morning'` | `'afternoon'` | `'evening'` |
| `photos` | No | Max `3` files, decoded JPEG `<= 1.5 MB` server-side (`<= 400 KB` compressed client-side), verified by magic bytes (`JPEG`/`PNG`/`WEBP`) |
| `consent` | Yes | Must be `true` with `consentVersion` (`2026-12-v1`) |

## HTTP API Contract (`POST /exec`)
- **Request**: `Content-Type: text/plain;charset=utf-8` JSON matching `BookingRequestPayload` (`v: 1`, `idempotencyKey`, `website` honeypot, optional `turnstileToken`, booking fields, optional `lat`/`lng`, `photos`). Max payload `4 MB`.
- **Responses**:
  - Success: `{ "ok": true, "bookingId": "KM-2026-00001", "duplicate": false }`
  - Validation failure: `{ "ok": false, "code": "INVALID", "fields": ["mobile", ...] }`
  - Rate limit / Lock contention: `{ "ok": false, "code": "BUSY" }`
  - Kill switch (`bookings_open = FALSE`): `{ "ok": false, "code": "CLOSED" }`
  - Unexpected error: `{ "ok": false, "code": "ERROR" }`

## Google Sheets & Drive Layout
- **Tabs (`KindMate Operations Database`)**:
  - `Bookings` (32 header-matched columns including `Latitude`, `Longitude`, `Maps Link`, `Photo Folder`, `Photo Status`, `Status`, `Team Alert Status`, `Consent Version`, `Idempotency Key`, `Last Updated`)
  - `Services` (`Service ID`, `Name`, `Active`)
  - `Technicians` (Phase 2 readiness; unused in Phase 1 customer UI)
  - `Activity` (`onStatusEdit` audit trail)
  - `Logs` (error & notification failure diagnostics)
  - `Config` (`bookings_open`, `max_photos`, `rate_per_mobile_per_hour`, `rate_global_per_minute`, `alert_channel`, `alert_email_to`, `retention_photo_days`, `retention_data_days`, `turnstile_enabled`, `consent_version`)
- **Drive Hierarchy (`DRIVE_ROOT_FOLDER_ID` / `KindMate Business`)**:
  - `Bookings Photos/<BookingID>/` — restricted folder created per booking containing `details.json` (clean JSON record without image binaries) and uploaded JPEG photos (`photo_1.jpg..photo_3.jpg`).
  - `Backups/` — weekly copies (retains newest 8).
  - `Business Documents/` — operational folder.
