# KindMate — Dashboard Setup Checklist (Google Cloud, Vercel, Apps Script, Drive & GitHub)

These steps live exclusively in external cloud dashboards and cannot be automated from application source code. Complete every section with the business Google account and Vercel project owner account before launch.

---

## 1. Google Cloud Console (Google Maps JavaScript API)

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select (or create) the billing-linked KindMate project.
2. Link an active **Billing** account (even for free-tier usage; `BillingNotEnabledMapError` occurs without billing).
3. Go to **APIs & Services -> Library**, search for **Maps JavaScript API**, and click **Enable**.
   - *(Only if later setting `CONFIG.MAP_SEARCH_ENABLED = true` in `src/config.ts`)*: also enable **Places API (New)**.
4. Create **two separate API keys** under **APIs & Services -> Credentials -> Create credentials -> API key**:
   - **Key A — `KindMate Maps — Production`**
     - **Application restrictions**: **Websites** (HTTP referrers)
     - Add exact referrer patterns:
       - `https://<your-custom-domain>/*` (if using a custom domain)
       - `https://www.<your-custom-domain>/*`
       - `https://<your-vercel-production-domain>.vercel.app/*`
     - **API restrictions**: **Restrict key** -> select **Maps JavaScript API** *(plus **Places API (New)** only if `MAP_SEARCH_ENABLED` is turned on)*.
   - **Key B — `KindMate Maps — Preview & Local`**
     - **Application restrictions**: **Websites** (HTTP referrers)
     - Add patterns:
       - `https://*-<your-vercel-team-or-user>.vercel.app/*`
       - `http://localhost:3000/*`
       - `http://127.0.0.1:3000/*`
     - **API restrictions**: **Restrict key** -> **Maps JavaScript API**.
5. Set daily quota caps & budget alerts:
   - Go to **APIs & Services -> Maps JavaScript API -> Quotas & System Limits** and set a conservative daily map-load cap (e.g. `1,000–5,000/day` for Vaniyambadi launch).
   - Go to **Billing -> Budgets & alerts** and create a monthly budget alert (50%, 90%, 100%) so unexpected traffic triggers an email rather than surprise charges.
   - Note: Never set wildcard `*` referrer restrictions. Use `?mapdebug=1` on any deployed URL to inspect the exact origin and referrer string KindMate expects (`https://<host>/*`).

---

## 2. Vercel Hosting & Environment Variables

1. Open your project in the [Vercel Dashboard](https://vercel.com/).
2. Go to **Project Settings -> Build & Development Settings** and verify:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Go to **Project Settings -> Environment Variables**:
   - Add `VITE_GOOGLE_MAPS_API_KEY` scoped to **Production** using **Key A** (Production key).
   - Add `VITE_GOOGLE_MAPS_API_KEY` scoped to **Preview** and **Development** using **Key B** (Preview/Local key).
   - **Important**: Vite bakes `VITE_*` variables into static JS at build time. After adding or changing `VITE_GOOGLE_MAPS_API_KEY`, trigger a **Redeploy** (Deployments -> `...` -> **Redeploy**, with build cache cleared if rotating keys).
4. Review **Project Settings -> Deployment Protection**:
   - Keep **Standard Protection / Vercel Authentication** enabled on **Preview** deployments if you want internal previews private, and **disabled** on **Production** so customers can book openly.

---

## 3. Google Apps Script, Google Sheets & Google Drive

1. Signed into the dedicated business Google account (with **2-Step Verification** enabled), open [script.google.com](https://script.google.com/).
2. Create a **standalone** project named **KindMate Booking Backend** (Project Settings -> Time zone `(GMT+05:30) Asia/Kolkata`, show `appsscript.json`).
3. Paste `backend/appsscript.json` and `backend/Code.gs`, click **Save**, then run **`setup()`** once and authorize requested permissions.
4. *(Optional custom root folder)*: Before running `setup()`, you may set `DRIVE_ROOT_FOLDER_ID` in **Project Settings -> Script Properties** to an existing private Drive folder ID. Otherwise `setup()` creates `KindMate Business` automatically and saves `DRIVE_ROOT_FOLDER_ID`, `SHEET_ID`, `PHOTOS_FOLDER_ID`, and `BACKUPS_FOLDER_ID`.
5. Set secret Script Properties in **Project Settings -> Script Properties**:
   - `TELEGRAM_TOKEN` (from `@BotFather`)
   - `TELEGRAM_CHAT_ID` (your private dispatch group/chat ID)
   - `TURNSTILE_SECRET` *(only if enabling Cloudflare Turnstile)*
6. Verify backend self-tests: select `selfTest` from the editor dropdown and click **Run**, then confirm **Execution log** prints `selfTest: ALL PASSED`.
7. Open **Triggers** (alarm clock icon) and set **Failure notification settings** to **Notify me immediately** on all 4 triggers (`retryFailed`, `dailySummary`, `backupSheet`, `onStatusEdit`).
8. Deploy Web App: **Deploy -> New deployment -> Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
   - Copy the `/exec` URL into `CONFIG.APPS_SCRIPT_URL` in `src/config.ts`.
   - For later backend updates, edit the **same** deployment (**Manage deployments -> Edit -> New version**) so the `/exec` URL stays identical.
9. Lock down Sheet & Drive permissions:
   - Open **KindMate Operations Database** and **KindMate Business** in Google Drive.
   - Confirm **General access** is **Restricted** (never "Anyone with the link").
   - Share **only** the Sheet (and `Bookings Photos` if needed) with named team Google accounts. Never share the Apps Script project itself.

---

## 4. GitHub Repository Hygiene & Branch Protection

1. Confirm `.env`, `.env.*` (except `.env.example`), `node_modules/`, and `dist/` remain excluded in `.gitignore`. Never commit API keys or secrets.
2. In **GitHub -> Repository Settings -> Branches -> Add branch protection rule** (`main`):
   - Enable **Require a pull request before merging**.
   - Enable **Require status checks to pass before merging** (e.g., `npm run lint` and `npm run build`).
   - Restrict force-pushes and deletions on `main`.
