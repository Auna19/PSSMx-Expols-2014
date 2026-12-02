# PSSMx Expols — Alumni Platform (Police Secondary School, Minna — 2014 Set)

**One School. One Set. A Lifetime of Brotherhood.**

PSSMx Expols is the official digital community, membership management, monthly contribution tracking, financial transparency, and historical data migration platform for the **2014 graduating set of Police Secondary School, Minna**.

## Key Features
- **Public Landing Page & School Archive:** Official crests, authentic school/alumni photography, Motto slideshow, editable Story/Mission/Vision/Values, and category-filtered gallery with fullscreen lightbox.
- **Membership & Account Claiming:** 19-field alumni registration (locked to the `2014` set), configurable registration approval, and secure account claiming for members with pre-existing manual records from **July 2026**.
- **Monthly Contributions (₦1,000/mo) & Financial Transparency:** Year-based monthly tracker, multi-month receipt submission (250–300 KB upload limit), admin approval/rejection workflow, open member financial ledger, and CSV/Excel/PDF exports.
- **Historical Data Import & Migration Centre:** Excel (`.xlsx`) and CSV import wizards for members, historical contributions (Monthly Column & Transaction formats), expenses, opening balances, reconciliation, error reports, and batch rollback.
- **Community Collaboration:** Privacy-aware Alumni Directory, real-time Community Chat (presence, typing indicators, replies, attachments), Document Sharing, Announcements, and Events with RSVP.

## Tech Stack
- **Frontend:** Next.js 15 (App Router, JavaScript), React 19, Tailwind CSS v4
- **Backend & Database:** Supabase (PostgreSQL, Row Level Security, Auth, Storage, Realtime)
- **Charts & Exports:** Recharts, SheetJS (`xlsx`), jsPDF (`jspdf`, `jspdf-autotable`)
- **Testing:** Playwright (`@playwright/test`)
- **Icons:** Lucide React

## Quick Setup Guide

### 1. Create a Supabase Project & Run Migrations
In your Supabase Dashboard → **SQL Editor**, run the migration files in order:
1. `supabase/migrations/001_schema.sql`
2. `supabase/migrations/002_rls_and_functions.sql`
3. `supabase/migrations/003_storage_and_realtime.sql`
4. `supabase/migrations/004_seed_initial_data.sql`

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase project keys:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

### 3. Run Locally
```bash
npm install
npm run dev
```

### 4. Promote the First Super Admin
Register your account on `/register`, then run this once in the Supabase SQL Editor:
```sql
UPDATE public.user_roles
SET role = 'super_admin'
WHERE profile_id = (SELECT id FROM public.profiles WHERE email = 'your-admin@email.com');
```

## Automated Testing & Git Pre-Push Check
Playwright end-to-end tests (`tests/e2e.spec.js`) are wired into `.githooks/pre-push` so every `git push` automatically runs `npm run build` and `npx playwright test` locally before pushing to GitHub:
```bash
npm run test:e2e   # Run Playwright E2E suite
npm run verify     # Run production build + Playwright E2E suite
```
