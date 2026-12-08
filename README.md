# TripSplit

> **Plan the route together, split every rupee fairly, settle in the fewest payments.**

Built for **GDG IIT Patna × Hack2Skill** — a mobile-first, real-time collaborative group trip planner with multi-stop routes, late-joiner & early-leaver fairness, deterministic integer-paise math, and minimised debt settlement.

---

## 1. Overview & Demo Trip Instructions

TripSplit lets a group of travellers:
1. **Plan** a multi-stop route with different travel modes per leg (`car/cab`, `bus`, `train`, `flight`, `bike`, `walk`).
2. **Collaborate** via invite link `/join/[code]` or 6-character code, with live multi-user sync.
3. **Track** shared & pre-booked fixed expenses with automatic late-joiner and early-leaver eligibility rules.
4. **Settle** with live balances, ledger drill-downs, visual analysis charts, and a minimised settlement plan.

### One-Click Demo Trip ("Rajasthan Trip")
1. Open the app (`http://localhost:3000`) and click **"Try the demo trip"**.
2. A fresh read/write sandbox copy of **Rajasthan Trip** (Day 1–6, Delhi → Jaipur → Ajmer → Pushkar → Udaipur) opens with the exact Section 13 fixture:
   - **Aman** (Admin, joined Day 1), **Riya** (Day 1), **Karan** (Day 1), **Neha** (joined Day 4).
   - Total spend **₹14,600** across 4 expenses; Neha is not charged for Day 1 hotel or Day 2 dinner.
   - Use the **Demo Persona Switcher** bar at the top of the workspace to switch between Aman, Riya, Karan, and Neha in one click and verify Admin vs. Member permissions and live sync!

---

## 2. Feature List (Core + Extras)

### Core Requirements (P0)
- **Trip & Group Management**: Create trips (name, origin, destination, dates, INR/USD/EUR/GBP), 6-char join code + `/join/[code]`, join timestamp (`joined_at`), mark left (`left_at`) & rejoin, Admin/Member roles with last-admin guard, Dashboard with Planning/Ongoing/Closed statuses.
- **Multi-Stop Route Planning**: Auto-created origin & destination, insert stops anywhere (`+ Add stop here` inheriting outgoing leg mode), reorder stops (drag-and-drop + up/down), per-leg travel modes (car, bus, train, flight, bike, walk), stop arrival/departure/duration/notes.
- **Expense Tracking**: Quick-entry bottom sheet (`+` button), Equal & Exact splits (`₹X left to assign` live guard), late-joiner/early-leaver eligibility defaults with Admin-only `force_included`, Fixed/pre-booked costs section, edit/soft-delete with activity log, day-grouped list with search & filters.
- **Live Balances & End-of-Trip Summary**: Per-member net balance (`+`/`−`), expandable Paid/Consumed breakdown, suggested settlement preview, Admin Close/Reopen trip, Recharts Donut (category), Bar (day-wise across full range), Grouped Bar (paid vs. consumed), and Minimised Settlement Plan.
- **Authentication**: Guest ("Continue as guest"), Magic Link, and Google sign-in flows.

### Extra Features Implemented (Sections 10 & 10.1)
All extras below are live in the app and covered by unit tests where applicable:
- **X1 – One-Click Pre-filled Demo Trip ("Rajasthan Trip")**: Read/write sandbox per visitor + Demo Persona Switcher.
- **X2 – Realtime Sync**: Server-Sent Events (`/api/trips/[id]/events`) in local SQLite mode + Supabase Realtime schema/publications ready for cloud deployment.
- **X3 – Interactive Route Map**: Leaflet + OpenStreetMap polyline map with Nominatim geocoding, SQLite cache, and graceful offline fallback.
- **X4 – UPI Deep-Link & QR Settlement**: `upi://pay?pa=...&am=...&cu=INR` deep links, offline SVG QR codes, `upi_id` profile storage, and `"Mark as paid"` status toggles.
- **X5 – Share Settlement & Invites to WhatsApp**: `wa.me` deep links for both trip invites and final settlement summaries.
- **X6 – AI Stop Suggestions**: Server route `/api/ai/stop-suggestions` calling Gemini (`GEMINI_API_KEY`, cached in SQLite) with graceful offline/quota fallback. Never touches money math.
- **X7 – Activity Feed**: Chronological `activity_log` tracking joins, leaves, rejoins, route edits, expenses, transfers, and trip close/reopen.
- **X8 – Export CSV & Print/PDF Summary**: One-click CSV export on Expenses tab and print stylesheet for PDF summary.
- **X9 – Percentage & Shares Split Types**: Using the same deterministic largest-remainder rounding.
- **X11 – Dark Mode**: CSS-variable theme toggle persisted in `localStorage`.
- **X14 – Explain My Balance (Ledger Drill-Down)**: Tap any member on Balances to see every affecting row, running balance matching net exactly, and a collapsed `"Not charged"` group with exact reasons (`Joined after this date`, `Left before this date`, `Not selected`).
- **X15 – Mid-Trip Settle-Up**: `"Record Payment"` modal stores transfers that adjust net balances and final settlement immediately without altering total spend or category charts.
- **X16 – Spend by Stop & Journey Mode**: Optional stop link on expenses (auto-matched from stop date window), spend badges on the Route timeline, plus "Spend by Stop" bar chart and "Cost by Travel Mode" table in Summary.
- **X17 – Budget & Forecast**: Optional trip & category budgets with progress bar, daily variable run-rate forecast (excluding fixed costs), and amber/red alerts.
- **X19 – Foreign-Currency Expenses**: Live FX rate fetch via Frankfurter API with manual override, locking `round(original * rate)` at save time.
- **X20 – Live "Today" View**: Overview card showing Day X of Y, current stop / "In transit", next leg, today's spend, and one-tap add expense.
- **X21 – Trip Wrapped Recap Card**: Shareable `/trips/[id]/wrapped` stats card with PNG image download (`html-to-image`) and WhatsApp share.

---

## 3. Tech Stack & Architecture

- **Framework**: Next.js 16 (App Router) + TypeScript + React 19
- **Styling**: Tailwind CSS v4 + `lucide-react` icons + CSS theme variables (`#1E1B6B` primary indigo, `#FF8A2B` accent orange)
- **Pure Logic Layer**: `src/lib/finance/` — zero side effects, integer minor units (`bigint` / integer paise), tested with **Vitest**
- **Charts & Map**: Recharts + Leaflet (OpenStreetMap + Nominatim) + `qrcode.react` + `html-to-image`
- **Validation**: Zod on both client and server
- **Database & Realtime**:
  - **Local Zero-Config Runtime**: Built-in `node:sqlite` (`data/tripsplit.db`) + Server-Sent Events (`/api/trips/[id]/events`)
  - **Supabase Cloud Ready**: Full PostgreSQL schema, Row Level Security (`is_trip_admin`, `is_trip_member`), deferred unique constraints, and transactional RPCs in `supabase/migrations/001_schema.sql`

```
Browser (React 19 + Recharts + Leaflet)
   ├── Optimistic / Zod-validated API Calls ──▶ Next.js Route Handlers (/api/trips/...)
   │                                                ├── Zod + Role/Closed Guards
   │                                                ├── Pure Finance Math (src/lib/finance)
   │                                                └── SQLite Tx / Supabase RPC
   └── SSE EventSource (/api/trips/[id]/events) ◀── EventEmitter Bus (live multi-tab sync)
```

---

## 4. Setup Steps

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (optional for local mode; copy .env.example to .env.local)
cp .env.example .env.local

# 3. (If deploying with Supabase) Run supabase/migrations/001_schema.sql in Supabase SQL Editor

# 4. Run unit tests
npm test

# 5. Start development server
npm run dev
```

Open `http://localhost:3000`.

---

## 5. Environment Variables

| Variable | Required | Scope | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Optional (cloud) | Public | Supabase project URL (local SQLite runs automatically if unset) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional (cloud) | Public | Supabase anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional (cloud) | Server only | Service role key for secure `/join/[code]` membership inserts |
| `GEMINI_API_KEY` | Optional | Server only | Gemini API key for AI stop suggestions (never used for money) |
| `NEXT_PUBLIC_APP_URL` | Optional | Public | Canonical URL for invite links (defaults to `window.location.origin`) |

---

## 6. How Late-Joiner / Early-Leaver Logic Works

In `src/lib/finance/eligibility.ts`, every `expense_date` is a calendar date (`YYYY-MM-DD`) in the trip timezone (default `Asia/Kolkata`):

```
eligible(member, expense_date) =
  date(joined_at, trip_tz) <= expense_date
  AND (left_at IS NULL OR expense_date <= date(left_at, trip_tz))
```

- When an expense is created or edited, eligible members are selected by default.
- Ineligible members appear greyed out under **"Not on trip on this date"** with a tag (`Joins Dec 4` or `Left Dec 5`).
- Only a **Trip Admin** can explicitly toggle an ineligible member (`force_included = true` badge).
- Split rows are persisted explicitly at save time so future joins/leaves never silently rewrite past expenses.
- **Example**: Neha joins on **Day 4**. She is automatically excluded from Day 1 Jaipur hotel (₹9,000 fixed) and Day 2 Jaipur dinner (₹2,400), and automatically included in Day 4 scooter rental (₹1,200) and Day 5 Pushkar dinner (₹2,000).

---

## 7. How Rounding & Settlement Work

### Integer Minor Units & Largest-Remainder Rounding (`src/lib/finance/split.ts`)
- All monetary values are stored strictly as **integer minor units** (paise/cents). Never floats.
- For an equal split of `total` among `n` participants:
  - `base = Math.floor(total / n)`
  - `remainder = total - base * n`
  - Participants are sorted deterministically by `(joined_at ASC, member_id ASC)`; the first `remainder` participants receive `+1` minor unit.
  - Example: `₹1,000.00` (`100000` paise) ÷ 3 = `33334 + 33333 + 33333 = 100000` paise.

### Debt Simplification (`src/lib/finance/settlement.ts`)
- For each member: `net = paid - consumed + transfers_out - transfers_in`. Sum of all nets is always `0`.
- Circular debts (`A→B→C→A`) cancel out automatically because only net balances enter settlement.
- For `≤ 12` non-zero members, **bitmask DP** partitions balances into the maximum number of zero-sum subgroups, then applies **exact-match + greedy** settlement within each subgroup (achieving the theoretical minimum number of payments, always `≤ n - 1`).
- **Demo Fixture Verification**:
  - Aman: paid ₹9,000, consumed ₹4,600 → **+₹4,400**
  - Riya: paid ₹2,400, consumed ₹4,600 → **−₹2,200**
  - Karan: paid ₹1,200, consumed ₹4,600 → **−₹3,400**
  - Neha: paid ₹2,000, consumed ₹800 → **+₹1,200**
  - **Minimised settlement (3 payments)**: Karan pays Aman ₹3,400; Riya pays Neha ₹1,200; Riya pays Aman ₹1,000.

---

## 8. Concurrency & Data Integrity Approach

- **Append-style writes**: Each stop, expense, and transfer is its own row, preventing unrelated additions from overwriting each other.
- **Optimistic concurrency (`version`)**: Editable trips, stops, and expenses carry an integer `version`. Updates execute `WHERE id = ? AND version = ?` and increment `version`. Stale writes return `409 Conflict` with `"Someone just changed this – review and retry"`.
- **Atomic transactions**: Multi-row stop insertions (`insert_stop_after`), stop reordering (`reorder_stops`), and expense+split writes (`create_expense_with_splits`) run inside single database transactions.
- **Derived balances**: Balances are always computed deterministically from expenses + transfers rather than stored as mutable counters, so they cannot drift.

---

## 9. Responsive Screenshots & Verification

Verified across `360px` mobile viewports (bottom tab bar + floating `+` sheet) and desktop viewports (sidebar workspace + charts + route map) with light and dark themes.

---

## 10. Open-Source Libraries & AI Usage Note

- **Libraries**: Next.js, React, Tailwind CSS, `lucide-react`, Recharts, Leaflet, Zod, `qrcode.react`, `html-to-image`, Vitest, `@supabase/supabase-js`, `@supabase/ssr`.
- **Important Note on AI/LLM**: Any Gemini API usage (`X6` AI stop suggestions) is strictly limited to non-monetary travel recommendations. **No LLM is ever used for money, splits, balances, or settlement math** — all financial logic is deterministic TypeScript in `src/lib/finance/`.
