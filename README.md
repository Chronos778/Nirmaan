# Nirmaan

**Connecting construction people, sites, materials and money in one real-time app.**

Built for **PS-03**, Nirmaan replaces scattered spreadsheets, WhatsApp messages and paper muster rolls with a single shared operational picture. Every move — reassigning workers, shifting cement between sites, delaying a bill, logging progress or stopping work for rain — shows its **exact impact before you confirm**, then syncs across every phone and the office within a second or two.

**Live app:** [nirmaan-green-delta.vercel.app](https://nirmaan-green-delta.vercel.app) · **Office view:** [`/#office`](https://nirmaan-green-delta.vercel.app/#office) · **Assumptions & formulas:** [ASSUMPTIONS.md](ASSUMPTIONS.md)

---

## Contents

- [Who uses it (roles & views)](#who-uses-it-roles--views)
- [App guide — screen by screen](#app-guide--screen-by-screen)
- [Smart tools & everyday workflows](#smart-tools--everyday-workflows)
- [How everything stays connected](#how-everything-stays-connected)
- [Quick start (local development)](#quick-start-local-development)
- [Project structure](#project-structure)
- [Commands reference](#commands-reference)
- [Backend & Supabase setup](#backend--supabase-setup)
- [Key assumptions & formulas](#key-assumptions--formulas)
- [Privacy, offline & license](#privacy-offline--license)

---

## Who uses it (roles & views)

Contractors and office managers get the **wide office view** on desktop (`/#office`) and the **phone view** on mobile, and can switch anytime from the account menu. Site supervisors always get the streamlined phone view.

| Role | What they see & can do |
| --- | --- |
| **Contractor** | Everything across every site, workers, stock, budgets, bank balance, bills, reports, and team invites. |
| **Office manager** | Same day-to-day control as the contractor, except inviting or removing team members. |
| **Site supervisor** | Only their assigned sites and crews. Marks attendance, reports material/progress/issues, and calls suppliers. **The server never sends them budgets, bills, bank balance, wages or spending.** |

Supervisors and managers are optional — a contractor can run the whole company alone. Workers never need to install or sign into the app.

The entire app runs in **English, मराठी (Marathi), and हिंदी (Hindi)** via the `EN | मरा | हिं` toggle (available right on the sign-in screen and inside the app).

---

## App guide — screen by screen

### 1. Today
Your morning command center:
- **Needs you** — highlights urgent actions first: missing attendance, trade shortages (ranked by rupees at risk), stock shortfalls, and tight cash dates.
- **Sites snapshot** — live status, people in, `% built` vs `% spent`, handover date, and late/on-track indicator.
- **Money & Who's in today** — bank balance, this week's wages so far, lowest cash date, and headcount by trade (including free at camp and absent).
- **Overview / Board** switch (desktop) and **Share summary** to copy or send a WhatsApp-ready daily brief.

### 2. Workers
Manage your entire labour pool across sites and the labour camp:
- Search workers, filter by site pill or trade, and see each site's daily wage bill and shortages at a glance.
- **Attendance roll call** — mark full day, half day, absent, or overtime (up to 12 hrs/day). Missing marks default to present when a day closes.
- **Spoken attendance** — speak who came in English, Hindi, or Marathi and let Nirmaan pre-fill the checkboxes for you to review.
- **Worker profiles** — add/edit phone (`tel:` link), trade, day rate, advances, monthly attendance calendar, and past attendance history.
- **Past attendance & Import CSV** — backfill missed days or bulk-import workers (sample CSVs live in [`demo-csv/`](demo-csv)).

### 3. Sites
Track every active and handed-over project on one screen:
- Filter by **All / Behind / On track / Stopped**.
- **Interactive map** — all sites pinned with live OpenFreeMap street tiles (boundary layers removed before load) and smart label clustering. Works offline using local rail/road geometry as fallback.
- **Site sheet** — open any site to see crew shortages with one-tap recommendations, progress timeline & site photos, `Location → Change` (tap map, enter lat/lng, or paste a Google Maps URL), **Projected final cost (EAC) & CPI**, stop/restart work (rain, inspection, etc.), add expense, or hand over.

### 4. Stock
See material runway across every site before work stalls:
- Track built-in materials (**Cement, Steel, Blocks**) plus any custom materials you add.
- Visual runway bars show days left until the next delivery truck (excluding Sundays).
- Record **arrivals**, **usage**, **truck delays**, or **site-to-site transfers** (picks the nearest site that has sent attendance and can spare the full shortage, adding the tempo trip cost automatically).

### 5. Money
Connect site work directly to cashflow across four sub-tabs:
- **Cashflow** — bank balance, this week's wages, upcoming bills/client receipts, lowest-balance alert, and a visual balance-after-each-payment chart.
- **Sites** — client money received vs. spent, budget bar, and **PMI/PMBOK Earned Value forecast** (`EAC` and `CPI`, shown once a site is at least 10% built).
- **Wages** — live breakdown by site and camp, editable day rates, advances deducted automatically on Saturday payday.
- **History** — searchable ledger of expenses, trips, bills, receipts, and wage payouts (keeps the latest 2,000 lines from past days), plus **Bill / Income**, **Payroll CSV**, and **Print**.

### 6. Calendar
Every important date derived automatically from your records — project handovers, milestones, payment dates, truck deliveries, and Indian public holidays — with a **Month / Projects (Gantt)** toggle, category filters, and a directional **Back to today** jump button when browsing other months.

### 7. Contacts
One-tap directory of suppliers and numbers shared with supervisors, plus the ability to call directly from a site when materials run low.

---

## Smart tools & everyday workflows

- **Ask Nirmaan (Voice & text assistant):** The mic button on every screen understands one spoken or typed command in English, Hindi, Marathi, or a mix — announcements by phone, attendance, worker moves, stock updates, expenses, bills, questions (*"Who is absent today?"*), and screen navigation. It **always shows what it will change first and waits for confirmation** (phone calls require a second tap). If Gemini is unreachable, common commands fall back to word-by-word local matching, then browser speech-to-text.
- **Bill photo scanner:** Snap or upload a vendor bill inside the money/expense form to pre-fill amount, date, and details via Gemini. You always review and save manually — photos are never stored by the scanner.
- **WhatsApp, SMS & automated calls:** **Report → WhatsApp practice** and **Report → Call the workers** work in practice mode out of the box. For live gateways, see the [WhatsApp/SMS guide](server/whatsapp/README.md) and [calls guide](server/calls/README.md).
- **Impact preview & selective undo:** Every assignment, stock transfer, or payment change runs through a preview showing ripple effects (e.g. which other site goes short or when cash dips). Undoing an earlier entry automatically re-settles dependent changes.
- **Reports, export & backup:** Share a site-scoped or company-wide WhatsApp daily summary, export **Attendance / Payroll / Change Log CSVs** (formula-injection safe), or export/import a full scenario JSON.

---

## How everything stays connected

Every change is appended as a single event entry. Headcount, stock runways, daily wages, project spend, projected finish dates and cashflow are **always derived consistently** from the base records plus the event list — using the exact same rules on phones, in the office, in WhatsApp bots, and inside the server's `open-day` job.

```mermaid
flowchart LR
  subgraph Input["Capture anywhere"]
    P["Phone App\n(Supervisor / Boss)"]
    O["Office Board\n(#office)"]
    V["Voice / Bill Scan\n(Gemini + fallback)"]
    W["WhatsApp / SMS\n& Calls"]
  end

  subgraph Core["Single Source of Truth"]
    S["settle()\nValidate & resolve conflicts"]
    E["ops/\nHeadcount · Stock · Wages · Cash · EVM"]
    D["day.ts / open-day\nAuto-close day (IST)"]
  end

  P & O & V & W --> S --> E
  E --> D
  E --> R["Live impact preview\n& real-time sync (Supabase)"]
```

- **Real-time sync & offline safety:** Changes appear on every connected screen within 1–2 seconds with who made them and when. If a phone loses signal, edits queue locally in `store.ts` and sync once reconnected. A service worker caches the app shell for offline reloads.
- **Conflict resolution:** If two people assign the same worker simultaneously, the first change to arrive wins and the second person is notified — never silently overwritten.
- **Automatic day rollover (IST):** The first person to open the app on a new working day closes the previous day into permanent records (wages, stock used, progress, and Saturday payday resets). Sunday belongs to Saturday; days nobody opened the app cost nothing and use nothing.

---

## Quick start (local development)

```bash
npm install
npm run dev
```

- Open `http://localhost:5173` (or `http://localhost:5173/#office` to force the wide office view).
- **Try on your phone over Wi-Fi:** run `npm run phone` and open the printed `Network` URL (allow Node through Windows Firewall if prompted, or share a mobile hotspot on venue Wi-Fi).
- **Run with zero Supabase setup:** `npm run demo` starts an in-memory local Supabase stand-in preloaded with sample companies and logins (no Docker required).

---

## Project structure

```text
src/
  main.tsx            App entry point and service-worker registration
  setup.test-env.ts   Shared Vitest setup (loads sample dataset)
  app/                Shell, routing, auth Gate, Home, Phone, Tray, Safety, shared context
  pages/              Top-level tabs (Today, Overview, Workers, Sites, Stock, Money, Calendar, Contacts, Team)
  sheets/             Slide-over forms and dialogs (attendance, expenses, assistant, reports, calls, import)
  components/         Shared UI pieces (Art, AskButton, Hat, Icon, People, SitePhotos, Timeline)
  maps/               MapLibre maps, style sanitizer, rail/road geometry and pin helpers
  voice/              Voice assistant, mic capture, offline word matcher and speech helpers
  domain/             Pure rules & models (data, sample, dates, day, events, settle, ops.ts, ops/*)
  services/           Supabase, offline store, photos, CSV/JSON I/O, bill reader, calls, WhatsApp, i18n
  styles/             Tokens, base styles, split component/widget styles and view stylesheets
  assets/items/       Built-in sample material thumbnails (cement, steel, blocks)
server/
  whatsapp/           WhatsApp Cloud, OpenWA, Twilio & SMS webhook handlers and tests
  calls/              Automated worker call server and tests
supabase/
  migrations/         PostgreSQL schema, RLS policies and RPC functions
  source/             Edge Function sources (join, open-day, read-bill, hear-attendance, assistant)
  functions/          Bundled Edge Functions deployed to Supabase
  checks/             Role & RLS security access test script
scripts/              Demo server, database e2e runner and automated hygiene check
e2e/                  Playwright smoke test
demo-csv/             Sample worker CSV files for Import CSV
```

Unit tests (`*.test.ts` / `*.test.js`) are co-located right next to the modules they test.

---

## Commands reference

| Command | What it does |
| --- | --- |
| `npm run dev` | Start Vite dev server (connects to configured Supabase project) |
| `npm run dev:local` | Start Vite against local Docker Supabase (`--mode localdb`) |
| `npm run phone` | Expose dev server to phones on the same Wi-Fi network |
| `npm run demo` | Run the full app locally with in-memory sample companies & auth |
| `npm run check` | Automated hygiene check (conflict markers, `console.log`/`debugger`, null bytes, external links) |
| `npm test` | Run all Vitest unit & gateway tests |
| `npm run test:e2e` | Run Playwright smoke test (`e2e/smoke.mjs`) |
| `npm run test:db` | Run database rules & multi-device sync simulation (`scripts/e2e.mjs`) |
| `npm run test:access` | Verify RLS/role isolation against local Supabase |
| `npm run build` | Type-check (`tsc --noEmit`) and build production bundle into `dist/` |
| `npm run functions` | Bundle all 5 Supabase Edge Functions from `supabase/source/` |
| `npm run whatsapp` / `sms` / `openwa` / `whatsapp:twilio` | Start the optional WhatsApp/SMS gateway |
| `npm run calls` | Start the optional outbound worker call server |

---

## Backend & Supabase setup

Supabase handles auth, database records, row-level security, real-time sync, private photo storage, and Edge Functions. The app uses the live project unless `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` are set (the client key in `src/services/cloud.ts` is publishable and safe to expose).

- **Local Supabase (isolated from production):** start Docker, run `npx supabase start`, then `npm run dev:local`. Confirmation emails land at `http://127.0.0.1:54324`.
- **Edge Functions:** after editing `supabase/source/*` or any shared domain rule (`src/domain/ops.ts`, `settle.ts`, `day.ts`, `data.ts`), run `npm run functions` and redeploy the affected functions.
- **Production checklist before real customer onboarding:**
  1. Set **Site URL** and redirect URLs in Supabase *Authentication → URL Configuration*.
  2. Configure custom **SMTP** in *Authentication → Emails* (built-in email only reaches org members with low rate limits).
  3. Enforce minimum password length of `8` in *Authentication → Sign In / Providers → Email*.
  4. Add per-company rate limiting on AI Edge Functions (`read-bill`, `hear-attendance`, `assistant`) before public multi-tenant rollout.

---

## Key assumptions & formulas

Full details live in [ASSUMPTIONS.md](ASSUMPTIONS.md). Highlights:

- **Worker suggestions:** never leaves the worker's own site short → prefers main trade over secondary skill → earliest arrival → lowest cost. Max travel cap: 4 hours.
- **Travel time:** local train minutes along the Virar–Dahanu line; road estimates (`1.33×` straight-line at `35 km/h`) beyond 25 km, plus 25 min pack-up buffer.
- **Wages & overtime:** Saturday payday; half day = `0.5×`, absent = `0`, overtime = `1.5×` hourly rate (capped at 12 hrs/day). Camp wait time is charged to the company, not a project.
- **Projected final cost (PMI/PMBOK EVM):**
  - `CPI = (budget × percentDone) / spent`
  - `EAC = spent / percentDone` (shown once a site is at least **10% built** to avoid noisy early forecasts).
- **Maps & geocoding:** street tiles load on demand from [OpenFreeMap](https://openfreemap.org/) (boundary layers stripped and null numeric filters sanitized in `src/maps/borders.ts`); place search uses [Photon](https://photon.komoot.io/) by komoot; local coastal/rail/road lines in `src/maps/geo.ts` are from OpenStreetMap contributors (ODbL).

---

## Privacy, offline & license

- **AI features:** Bill photos, voice recordings, or typed assistant prompts (along with site/worker/material/payment names for matching) are sent to Google's Gemini API only when you use those features. Recordings and scanned bill photos are not retained by Nirmaan.
- **Sample data:** The starter company, people, budgets, pins, attendance history, and placeholder building/material photos are fictional demo data (`src/domain/sample.ts` and `src/assets/items/`).
- **License:** [MIT License](LICENSE) — © 2026 Chronos778, SC136, WillyEverGreen.
