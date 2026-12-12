# KindMate — Setup, Deployment & Operations Guide

KindMate is a mobile-first, bilingual (English & Tamil) Progressive Web App (PWA) for managed home-service requests in Vaniyambadi, Tamil Nadu, backed by a standalone Google Apps Script project using Google Sheets and Google Drive.

---

## Step 1: Create the Business Google Account
1. Create a dedicated Google account for the business (for example, `kindmate.vaniyambadi@gmail.com`) rather than using a personal account.
2. Turn on 2-Step Verification on this Google account so your Sheets, Drive folders, and Apps Script deployment stay protected.

---

## Step 2: Create the Standalone Apps Script Project and Run `setup()`
1. Signed into your business Google account, open [script.google.com](https://script.google.com) and click **New project**.
2. Name the project **KindMate Booking Backend**.
3. Open **Project Settings** (gear icon on the left):
   - Check **Show "appsscript.json" manifest file in editor**.
   - Confirm **Time zone** is `(GMT+05:30) India Standard Time (Asia/Kolkata)`.
4. Replace `appsscript.json` with the contents of `backend/appsscript.json`.
5. Replace `Code.gs` with the contents of `backend/Code.gs`, then click **Save**.
6. In the top toolbar, select `setup` from the function dropdown and click **Run**.
7. Grant the requested Google Sheets, Google Drive, Mail, and External Request permissions when prompted.
8. Open **Execution log** at the bottom and verify the checklist printed by `setup()`. It automatically created:
   - Spreadsheet: **KindMate Operations Database** (with `Bookings`, `Services`, `Technicians`, `Activity`, `Logs`, `Config` tabs)
   - Drive folder hierarchy: **KindMate Business > Bookings Photos**, **Backups**, **Business Documents**
   - Triggers: `retryFailed` (every 15 min), `dailySummary` (daily 20:00 IST), `backupSheet` (weekly Sunday 02:00 IST), and `onStatusEdit` (on spreadsheet edit).

---

## Step 3: Set Script Properties (Secrets) & Secure Sharing
1. In Apps Script **Project Settings -> Script Properties**, add:
   - `TELEGRAM_TOKEN`: Your Telegram Bot token from `@BotFather`
   - `TELEGRAM_CHAT_ID`: Your team group/channel chat ID
   - *(Optional)* `TURNSTILE_SECRET`: Only if enabling Cloudflare Turnstile spam protection
2. Open the **KindMate Operations Database** spreadsheet URL logged by `setup()`.
3. Click **Share** and grant Editor access **only** to named team Google accounts. Never enable "Anyone with the link".
4. Do **not** share the Apps Script project itself with team editors—only the owner needs script access.
5. In Apps Script **Triggers** (alarm clock icon), edit each trigger and turn on **Notify me immediately** (or daily) for execution failures.

---

## Step 4: Deploy the Backend Web App
1. In Apps Script, click **Deploy -> New deployment**.
2. Choose **Web app** as the deployment type:
   - **Description**: `v1`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
3. Click **Deploy** and copy the **Web app URL** ending in `/exec`.
4. **Testing vs Updating later**:
   - You can test unreleased script edits using **Deploy -> Test deployments** (`/dev` URL).
   - Whenever you update `Code.gs` for production, click **Deploy -> Manage deployments -> Edit (pencil icon) -> Version: New version -> Deploy** on the **same** deployment so your `/exec` URL never changes.

---

## Step 5: Configure `src/config.ts`
Open `src/config.ts` and replace the marked placeholders:
- `APPS_SCRIPT_URL`: Paste your `/exec` Web App URL.
- `WHATSAPP_NUMBER`: Official WhatsApp number with country code and no `+` (for example `919876543210`).
- `CALL_NUMBER`: Official support phone number (for example `+919876543210`).
- `GRIEVANCE`: Add the designated Grievance Officer name, phone, and Vaniyambadi office address.
- *(Optional)* `TURNSTILE_SITE_KEY`: Leave `''` to keep Turnstile off. If you set a site key, also add `https://challenges.cloudflare.com` to `script-src` and `frame-src` in `index.html`'s `Content-Security-Policy` meta tag, and set `turnstile_enabled` to `TRUE` in the Google Sheet `Config` tab.
- **Motion & Video Flags (`FX_ENABLED`, `FX_VIDEO_ENABLED`, `FX_EXPLAINER_SRC`)**: Motion enhancements (`public/fx.css`, `public/fx.js`) default to enabled and auto-adapt to device capability. Video slots stay hidden (`false` / `''`) until compressed clips are added per `docs/VIDEO_GUIDE.md`.
- **Live Vaniyambadi Map (`VITE_GOOGLE_MAPS_API_KEY`)**: Set `VITE_GOOGLE_MAPS_API_KEY` in `.env` (restricted by HTTP referrer in Google Cloud Console) to enable the lazy-loaded interactive service area map on Home; if unset or offline, KindMate shows an accessible Vaniyambadi coverage fallback.

---

## Step 6: Replace Images & Generate PWA Icons
1. **Service photos**: Add licensed, compressed photos (`<= 100 KB` each) at:
   - `public/assets/plumbing.webp`
   - `public/assets/electrical.webp`
   *(Until these files are added, the app automatically displays clean on-brand inline SVG illustrations.)*
2. **PWA PNG Icons (required for Android & iOS home-screen installation)**:
   - Use a PWA icon generator (such as [realfavicongenerator.net](https://realfavicongenerator.net) or [maskable.app](https://maskable.app)) with `public/assets/aistudio/Logo_without_background_4a57a5d8.png` (or `Logo_background_ae758dc4.png`).
   - Save the generated PNGs as:
     - `public/icons/icon-192.png` (192x192)
     - `public/icons/icon-512.png` (512x512, with safe-zone padding for `maskable`)

---

## Step 7: Proofread Tamil & Review Legal Pages
1. **Tamil proofreading**: All Tamil strings are grouped together in `TA_STRINGS` inside `src/i18n.ts`. Have a native Tamil speaker proofread them before launch.
2. **Legal review**: Have a lawyer review the Privacy Policy and Terms & Conditions text in `src/i18n.ts`, then set `SHOW_DRAFT_LEGAL_BANNER: false` in `src/config.ts`.

---

## Step 8: Build & Host Static Files (GitHub Pages)
1. Install dependencies and build the static bundle:
   ```bash
   npm install
   npm run build
   ```
   All files in `dist/` use relative paths (`./`) so the site works cleanly at `https://<username>.github.io/<repo>/` or any custom domain.
2. Push the `dist/` output to your GitHub Pages branch (for example via GitHub Actions `actions/deploy-pages`) or deploy `dist/` to Firebase Hosting.

---

## Step 9: Test on a Phone & Install
1. Open the hosted HTTPS URL on an Android Chrome browser and an iPhone Safari browser.
2. Tap a service card to open the booking form, then return or browse—on Android, the **Install KindMate** banner appears; on iPhone Safari, tap **Add to iPhone Home Screen** in the footer for Share-menu steps.
3. Submit a test booking and verify:
   - A `KM-YYYY-00001` reference appears on `#/done`.
   - The row appears in the `Bookings` sheet.
   - Photos appear in `KindMate Business > Bookings Photos > KM-YYYY-00001`.
   - Telegram receives the alert without phone numbers, full addresses, or photo links.

---

## Step 10: How the Team Manages Bookings in Google Sheets
- **Bookings tab**:
  - New requests arrive with `Status = NEW`.
  - Urgent rows are highlighted in soft amber; `COMPLETED` rows turn green; `CANCELLED` rows turn grey.
  - Update **Status** using the dropdown (`NEW -> CONTACTED -> TECHNICIAN ASSIGNED -> VISIT SCHEDULED -> QUOTATION PENDING -> APPROVED -> IN PROGRESS -> COMPLETED / CANCELLED`). Every change is automatically logged to **Activity** and updates **Last Updated**.
  - Columns are matched by **header name**, so you can safely reorder columns without breaking the backend.
- **Services tab**: Add a new row (`Service ID`, `Name`, `Active = TRUE`) here and a matching entry in `src/services.ts` to add a new service.
- **Config tab**: Toggle `bookings_open = FALSE` as an emergency kill switch to pause new submissions cleanly.

---

## Step 11: Backups & Retention
- **Automatic backups**: `backupSheet()` runs every Sunday at 02:00 IST, copies the spreadsheet to `KindMate Business > Backups`, and keeps the newest 8 copies.
- **Data retention**: `purgeOldData(true)` runs in **dry-run** mode by default and logs how many photo folders (`> retention_photo_days`, default 90) and personal rows (`> retention_data_days`, default 365) qualify for cleanup. Only when you manually run `purgeOldData(false)` from the Apps Script editor are old folders trashed and old personal fields anonymized.

---

## Step 12: Rollback
- **Frontend**: Revert to the previous Git commit / GitHub Pages deployment and re-run `npm run build`.
- **Backend**: In Apps Script -> **Deploy -> Manage deployments -> Edit**, select the previous working Version number and click **Deploy**.

---

## Step 13: Known Limits & Google Apps Script Quotas
Free consumer Gmail Apps Script quotas (per day):
- **Email recipients**: 100/day (`MailApp`). That is why **Telegram** (`alert_channel = TELEGRAM`) is the primary alert channel, and email checks `MailApp.getRemainingDailyQuota() > 10`.
- **URL Fetch calls**: 20,000/day (used for Telegram Bot API and optional Turnstile verification).
- **Trigger runtime**: 90 minutes total/day; 6 minutes max per single execution.
- **Locking & Concurrency**: `LockService` waits up to 20 seconds; under bursty traffic exceeding rate limits (`rate_per_mobile_per_hour=5`, `rate_global_per_minute=60`), users receive a friendly `BUSY` retry prompt without losing form data.

---

## Before Going Live Checklist
- [ ] `APPS_SCRIPT_URL`, `WHATSAPP_NUMBER`, `CALL_NUMBER`, and `GRIEVANCE` updated in `src/config.ts`
- [ ] `TELEGRAM_TOKEN` and `TELEGRAM_CHAT_ID` set in Apps Script Script Properties
- [ ] `setup()` run successfully and trigger failure notifications turned on
- [ ] Sheet shared only with named team Google accounts
- [ ] `plumbing.webp`, `electrical.webp`, `icon-192.png`, and `icon-512.png` added
- [ ] Tamil translations in `src/i18n.ts` proofread by a native speaker
- [ ] Privacy Policy & Terms reviewed by a lawyer and `SHOW_DRAFT_LEGAL_BANNER` set to `false`
- [ ] Full pass on `TESTING.md` completed
