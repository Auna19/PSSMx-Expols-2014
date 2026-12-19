# PSSMx Expols — Alumni Platform (Police Secondary School, Minna — 2014 Set)

**One School. One Set. A Lifetime of Brotherhood.**

PSSMx Expols is the official web and installable Android PWA community, membership management, monthly contribution tracking, and transparent financial management platform for the **2014 graduating set of Police Secondary School, Minna**.

## Key Features
- **Public Landing Page & School Archive:** Official crests, authentic school/alumni photography, Motto slideshow, editable Story/Mission/Vision/Values, live **Current Available Balance** highlight card, and category-filtered gallery with fullscreen lightbox.
- **Installable Android & Desktop PWA with Network Fallback:** Custom `192×192` & `512×512` app icons, animated breathing launch splash screen (`AppSplashScreen`), `manifest.webmanifest`, offline-safe Service Worker (`public/sw.js` + `public/offline.html`), live **Network Fallback Banner** (`NetworkStatusBanner` — red `"No network connection — Retrying..."` when offline and green `"Network restored"` when back online), one-tap install banner (`PwaInstallPrompt`), and **Android Web Push Notifications** (`web-push` + VAPID, batched fan-out) for announcements, community chat, and private messages.
- **High-Concurrency Performance (300+ Users):** Server-side `unstable_cache` + 30s ISR caching on public pages (`/`, `/gallery`), `/api/health` readiness endpoint, and batched Web Push delivery (`push-server.js`) verified with 0% errors across 300-user performance, stress, and spike tests.
- **Membership, Invitations & Account Lifecycle:** 19-field alumni registration (locked to the `2014` set), single-use expiring member invitations (`/register?invite=TOKEN`), administrator-created member accounts with secure password setup links, granular role permissions (`super_admin`, `admin`, `finance_officer`, `member`), account suspension/restoration, and Super Admin-only account deletion with financial record preservation.
- **Monthly Contributions (₦1,000/mo) & Payment Verification:** Year-based monthly tracker from **July 2026**, multi-month receipt submission (300 KB upload limit), and admin approval/rejection workflow (`All` selected by default).
- **Simplified Financial Management & Detailed Reporting:** Opening Balance (additive or replacement corrections by Super Admin), Additional Funds / Income and Expense entries with confirmation summaries, open member financial ledger (`Current Available Balance = Opening Balance + Approved Contributions + Other Income − Total Expenses`), and a tabbed **Expenses & Financial Reports** workspace with date-range contribution filtering, member-level grouping, and multi-sheet Excel, CSV, and print-ready PDF exports.
- **Community Collaboration, Voice Notes & Private Chat:** Privacy-aware Alumni Directory with direct **Send Private Message** action, real-time Community Channels (editable/deletable by Super Admin) with live unread count badges, 1-to-1 Private Direct Messages, image/document attachments, **Voice Note recording** (Pause, Resume, Stop, Cancel, Preview, Play, and full delete for all users), presence, typing indicators, replies, Document Sharing, Announcements, and Events with RSVP.
- **Cybersecurity Hardening:** Strict HTTP security headers & CSP (`next.config.mjs`), per-IP API rate limiting (`rate-limit.js`), and Super Admin security alert telemetry (`security-alerts.js` notifying `audit_logs`, in-app bell, and `SECURITY_ALERT_EMAIL`).

## Tech Stack
- **Frontend & PWA:** Next.js 15 (App Router, JavaScript), React 19, Tailwind CSS v4, Service Worker + Web App Manifest
- **Backend & Database:** Supabase (PostgreSQL, Row Level Security, Auth, Storage, Realtime)
- **Push, Charts & Exports:** `web-push` (VAPID), Recharts, SheetJS (`xlsx`), jsPDF (`jspdf`, `jspdf-autotable`)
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
8. `supabase/migrations/008_security_and_schema_fixes.sql`
9. `supabase/migrations/009_fix_chat_rls_recursion.sql`

### 2. Configure Environment Variables
Create a `.env.local` file in the project root (and add the same variables to your Vercel Project Environment Variables) with your Supabase keys, VAPID keys for Android Web Push, and optional Resend/Security/Upstash settings:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Web Push (generate via: npx web-push generate-vapid-keys)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your-vapid-public-key
VAPID_PRIVATE_KEY=your-vapid-private-key
VAPID_SUBJECT=mailto:policesecondaryschool01@gmail.com

# Optional: Direct transactional email & security alert emails
RESEND_API_KEY=your-resend-api-key
EMAIL_FROM=PSSMx Expols <noreply@yourdomain.com>
SECURITY_ALERT_EMAIL=policesecondaryschool01@gmail.com

# Optional: Distributed rate limiting on Vercel Serverless (Upstash Redis)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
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
- `docs/01_Design_Document.md` — Architecture, PWA, database schema, and role permissions
- `docs/02_PRD.md` — Product Requirements Document
- `docs/03_Technical_Document.md` — API routes, Supabase setup, security, and deployment notes
- `docs/04_Test_Cases.md`, `docs/05_Test_Plan.md`, `docs/06_Test_Report.md`, `docs/07_Test_Result.md`, `docs/08_Bugsheet.md`, `docs/09_Operations_Runbook.md`, `docs/10_API_Documentation_Postman_Guide.md`

## Automated Testing, CI & Git Pre-Push Check
Unit tests (`tests/unit/core.test.mjs`), Playwright E2E tests (`tests/e2e.spec.js`), and 300-user load testing (`scripts/load-test.mjs`) are configured alongside GitHub Actions CI (`.github/workflows/ci.yml`) and `.githooks/pre-push`:
```bash
npm run test:unit  # Run Node unit tests (rate limiter, RBAC, formatters)
npm run test:e2e   # Run Playwright E2E suite
npm run test:load  # Run 300-user performance, stress & spike benchmark
npm run verify     # Run unit tests + production build + Playwright E2E suite
```
