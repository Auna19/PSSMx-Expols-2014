# PSSMx Expols — Alumni Platform (Police Secondary School, Minna — 2014 Set)

**One School. One Set. A Lifetime of Brotherhood.**

PSSMx Expols is the official digital community, membership management, monthly contribution tracking, and transparent financial management platform for the **2014 graduating set of Police Secondary School, Minna**.

## Key Features
- **Public Landing Page & School Archive:** Official crests, authentic school/alumni photography, Motto slideshow, editable Story/Mission/Vision/Values, and category-filtered gallery with fullscreen lightbox.
- **Membership, Invitations & Account Lifecycle:** 19-field alumni registration (locked to the `2014` set), single-use expiring member invitations (`/register?invite=TOKEN`), administrator-created member accounts with secure password setup links, granular role permissions (`super_admin`, `admin`, `finance_officer`, `member`), account suspension/restoration, and Super Admin-only account deletion with financial record preservation.
- **Monthly Contributions (₦1,000/mo) & Payment Verification:** Year-based monthly tracker from **July 2026**, multi-month receipt submission (300 KB upload limit), and admin approval/rejection workflow.
- **Simplified Financial Management & Detailed Reporting:** Opening Balance (with audited Super Admin corrections), Additional Funds / Income and Expense entries with confirmation summaries, open member financial ledger (`Current Available Balance = Opening Balance + Approved Contributions + Other Income − Total Expenses`), and a tabbed **Expenses & Financial Reports** workspace with date-range contribution filtering, member-level grouping, and multi-sheet Excel, CSV, and print-ready PDF exports.
- **Community Collaboration:** Privacy-aware Alumni Directory, real-time Community Chat (channel management by Super Admin, 1-to-1 private Direct Messages, image/file attachments, presence, typing indicators, replies), Android Web Push notifications for announcements and chat, Document Sharing, Announcements, and Events with RSVP.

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
5. `supabase/migrations/005_simplification_and_invitations.sql`
6. `supabase/migrations/006_push_notifications.sql`
7. `supabase/migrations/007_direct_messages_and_chat_fixes.sql`

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase project keys (and optional `RESEND_API_KEY` / `EMAIL_FROM` for transactional invitation & account setup emails):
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

## Documentation
Project specifications and QA documentation live in [`docs/`](docs/):
- `docs/01_Design_Document.md` — Architecture, database schema, and role permissions
- `docs/02_PRD.md` — Product Requirements Document
- `docs/03_Technical_Document.md` — API routes, Supabase setup, and deployment notes
- `docs/04_Test_Cases.md`, `docs/05_Test_Plan.md`, `docs/06_Test_Report.md`, `docs/07_Test_Result.md`, `docs/08_Bugsheet.md`

## Automated Testing & Git Pre-Push Check
Playwright end-to-end tests (`tests/e2e.spec.js`) are wired into `.githooks/pre-push` so every `git push` automatically runs `npm run build` and `npx playwright test` locally before pushing to GitHub:
```bash
npm run test:e2e   # Run Playwright E2E suite
npm run verify     # Run production build + Playwright E2E suite
```
