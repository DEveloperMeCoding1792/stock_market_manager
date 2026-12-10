# Deployment & Free-Tier Operations Guide

## Zero-Cost Hosting Architecture
- **Frontend**: Vercel Free Tier (Static Vite SPA + `vercel.json` SPA rewrites & security headers)
- **Database / Auth / Storage**: Supabase Free Tier (500 MB PostgreSQL, 1 GB Private Storage, 50,000 MAUs)

## Step-by-Step Supabase Production Setup

1. Create a free project at [supabase.com](https://supabase.com) (select Mumbai `ap-south-1` region for lowest latency in India).
2. Open **SQL Editor** and run the full contents of `supabase/migrations/0001_initial_schema.sql`.
3. Verify in **Storage** that the `broker-statements` bucket exists and is marked **Private** (`Public: OFF`).
4. Open **Authentication → Providers → Email**:
   - Disable **Allow new users to sign up** (critical for single-owner security).
5. Open **Authentication → Users** → **Add User** → create your personal owner login.
6. Open **Authentication → URL Configuration**:
   - Set **Site URL** to your Vercel deployment URL (e.g. `https://your-app.vercel.app`).
   - Add Redirect URLs:
     - `https://your-app.vercel.app/**`
     - `http://localhost:5173/**` (for local development)

## Step-by-Step Vercel Deployment

1. Push the repository to your private GitHub repository (verify `.env*` is ignored by `.gitignore`).
2. Import the repository in [vercel.com](https://vercel.com) (Framework Preset: **Vite**).
3. Configure Environment Variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase `anon` public key (NEVER the `service_role` key)
4. Deploy. `vercel.json` handles React Router fallback rewrites and security headers automatically.

## Free-Tier Quotas & Backup Strategy

- **Supabase Free Tier**:
  - Database limit: **500 MB** (equity ledger rows take < 5 MB for years of active trading).
  - Storage limit: **1 GB** (keep uploaded contract notes/screenshots <= 10 MB each; compress large screenshots if needed).
  - Inactivity pause: Free projects pause after 7 days of zero API traffic; logging in or running a health check wakes it in ~30 seconds.
  - Backups: Free tier does not include automatic daily snapshots/PITR. Use **Settings → Backup & Data Recovery → Download Full JSON Backup** weekly and retain your original broker statement files locally.
