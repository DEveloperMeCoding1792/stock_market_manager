# EquityLedger India — Personal Equity Trading Journal

A private, single-owner Indian Equity Trading Journal and Financial Analytics web application built for **NSE & BSE** equity traders (**Intraday, Swing, and Positional**), targeting **₹0** hosting and infrastructure cost on **Supabase Free Tier + Vercel Free Tier**.

---

## Core Capabilities

- **Dashboard**: Real-time metrics computed strictly from database records (Capital, Realized/Unrealized P&L, Today/Month/Indian FY P&L, Win Rate, Profit Factor, Expectancy, Streaks, 6 interactive Recharts charts, Recent activity panels, Indian FY & custom date range filters).
- **Trading Journal**: Logical trades with multi-leg Buy/Sell executions, averaging, partial exits, weighted-average cost allocation, itemized brokerage & Indian statutory charges (STT, Exchange Txn, SEBI, GST, Stamp Duty, DP), trade detail view, and full CRUD.
- **Financial Calculation Engine (`src/engine/`)**: Pure, decimal-safe (`decimal.js`) engine decoupled from React UI and covered by unit tests.
- **Positions**: Open & closed equity positions with manual market price updates and explicit last-updated timestamps.
- **Trade Calendar**: Monthly P&L calendar with green/red/neutral indicators and daily drill-down modals.
- **Trading Analytics**: Overall, Strategy, Stock, Trading Style, Time (Weekday/Monthly/Quarterly/FY), and Drawdown/Risk analytics.
- **Trading Psychology**: Pre-market views, emotions before/after, confidence & discipline scores, mistake tags, lessons learned, and behavioral correlation tables.
- **Watchlist**: Multiple watchlists with planned entry/stop-loss/target levels and one-click conversion into a trade entry form.
- **Broker Statements & Document Vault**: Private Supabase Storage bucket (`broker-statements`) with SHA-256 duplicate detection, signed-URL previews (PDF, JPG/PNG, CSV, XLSX), multi-trade document linking, and a review-based CSV/XLSX execution import wizard.
- **Reports & Exports**: 12 downloadable reports in **CSV**, **XLSX**, and **PDF** formats reconciling with dashboard totals.
- **Risk Management**: Configurable capital, per-trade risk, daily/monthly loss, and open exposure limits with non-blocking warnings.
- **Backup & Recovery**: Full JSON backup export and validated duplicate-safe restore.

---

## Tech Stack (100% Free / Open Source)

- **Frontend**: React 19, Vite, TypeScript, React Router, TanStack Table, Recharts, Lucide Icons, SCSS (Dark Navy + Light themes)
- **Validation & Precision**: Zod, `decimal.js`
- **File Parsing & Exports**: PapaParse (CSV), ExcelJS (XLSX), jsPDF + jspdf-autotable (PDF)
- **Backend & Storage**: Supabase (PostgreSQL, Auth, Private Storage, Row Level Security)
- **Hosting**: Vercel Free Tier

---

## Quick Start (Local Development)

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` and fill in your Supabase project credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```
   > **Security Rule**: Never place `SUPABASE_SERVICE_ROLE_KEY` in frontend environment variables or commit `.env.local` to Git.

3. **Run database migrations**:
   Apply `supabase/migrations/0001_initial_schema.sql` in your Supabase SQL Editor (or via `supabase db push`).

4. **Disable public signup & create your single owner account**:
   - In Supabase Dashboard → **Authentication → Providers → Email**, disable **"Allow new users to sign up"** (or in Auth → Sign In / Providers, turn off public signups).
   - In Supabase Dashboard → **Authentication → Users**, click **Add user → Create new user** with your personal email and strong password.

5. **Run unit tests & local dev server**:
   ```bash
   npm run test:run
   npm run dev
   ```
