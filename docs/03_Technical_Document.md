# Technical Architecture Document — PSSMx Expols

**Stack:** Next.js 15 (App Router, JavaScript), React 19, Tailwind CSS v4, Supabase (PostgreSQL, Auth, Storage, Realtime)  
**Date:** December 2, 2026  

---

## 1. System Architecture Overview
PSSMx Expols is a full-stack web application built with **Next.js 15 (JavaScript)** and **Supabase**:
- **Frontend & SSR:** Next.js App Router (`src/app/`) with Server Components for public CMS/gallery fetching (`src/lib/site-data.js`) and Client Components for interactive dashboards, charts (`recharts`), and spreadsheet processing (`xlsx`).
- **Middleware (`src/middleware.js`):** Refreshes Supabase Auth cookies on each request and redirects unauthenticated users away from `/dashboard/*` and `/admin/*` to `/login`.
- **Database & Security:** PostgreSQL on Supabase with Row Level Security (RLS) enabled across all 25 tables, enforced via helper functions (`current_profile_id()`, `current_user_role()`, `is_admin()`, `is_finance_or_admin()`).
- **Server-Side Admin & Chat APIs:** Protected API routes under `src/app/api/*` verify active sessions and roles via `getAuthenticatedActor()` before using `createAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`).

---

## 2. Database Schema (`supabase/migrations/`)

| Migration File | Purpose |
| :--- | :--- |
| `001_schema.sql` | Creates 25 tables with foreign keys, `UNIQUE(member_id, year, month)` on `contribution_months`, indexes, and check constraints. |
| `002_rls_and_functions.sql` | Enables RLS, defines role policies, and creates atomic RPCs (`get_public_stats`, `get_financial_summary`, `approve_payment_submission`, `reject_payment_submission`). |
| `003_storage_and_realtime.sql` | Provisions buckets (`avatars`, `gallery`, `receipts`, `documents`, `chat-attachments`), storage RLS, and enables Realtime on `messages`, `notifications`, `chat_groups`. |
| `004_seed_initial_data.sql` | Seeds default `site_settings`, 6 `gallery_categories`, 5 authentic `gallery` photos, and 4 default `chat_groups`. |
| `005_simplification_and_invitations.sql` | Removes obsolete migration tables/functions, adds `user_roles.permissions`, `profiles` lifecycle columns, `member_invitations`, `financial_adjustments`, `account_status_history`, and updates `get_financial_summary()`. |
| `006_push_notifications.sql` | Adds `public.push_subscriptions` with RLS for Android/Web Push notifications. |
| `007_direct_messages_and_chat_fixes.sql` | Adds `is_direct` and `dm_pair_key` to `chat_groups`, participant-only DM RLS policies, and enables Realtime on `message_attachments`. |
| `008_security_and_schema_fixes.sql` | Hardens RLS on `profiles`, `chat_group_members`, `message_attachments`, `notifications`, `audit_logs`, and Storage buckets; fixes schema-drift columns (`deleted_by`, `accepted_profile_id`); adds 300-user performance indexes. |

### Key Architectural Guarantees
1. **Backend Permission Enforcement:** Server routes validate session, active profile status, role, and `user_roles.permissions` via `src/lib/auth-server.js`.
2. **Financial Integrity:** `get_financial_summary()` computes `Opening Balance + Approved Contributions + Other Income − Total Expenses` without double-counting.
3. **Self-Approval Prevention:** `approve_payment_submission()` explicitly rejects any attempt where `v_sub.member_id = v_admin_id`.
4. **PII Anonymisation on Deletion:** Deleting a member revokes auth access and anonymises PII while keeping financial and contribution records intact.

---

## 3. Project Structure
```text
├── public/
│   ├── images/                     # Official crest & school photographs
│   ├── icons/                      # 192x192 & 512x512 PWA app icons
│   ├── offline.html                # Branded offline fallback page with auto-retry
│   └── sw.js                       # Service Worker (cache, offline fallback & Web Push)
├── supabase/migrations/            # 001..008 SQL migrations
├── src/
│   ├── middleware.js               # Session refresh & /admin, /api/admin route protection
│   ├── lib/
│   │   ├── auth-server.js          # Server-side role & permission checks
│   │   ├── constants.js            # Dues constants, Nigerian states, defaults
│   │   ├── email-templates.js      # Branded HTML email templates
│   │   ├── formatters.js           # Naira, date, CSV/Excel/PDF exports
│   │   ├── mailer.js               # Transactional email sender
│   │   ├── push-server.js          # Batched VAPID Web Push dispatcher (batch size 30)
│   │   ├── rate-limit.js           # Per-IP sliding-window API rate limiter
│   │   ├── security-alerts.js      # Audit, in-app, and email security telemetry
│   │   ├── site-data.js            # Cached (30s ISR) public CMS/gallery loader
│   │   └── supabase/               # client.js, server.js, admin.js
│   ├── components/
│   │   ├── layout/DashboardShell.js
│   │   ├── providers/ProfileProvider.js
│   │   ├── public/                 # PublicNav, PublicFooter, GallerySection
│   │   ├── pwa/                    # AppSplashScreen, NetworkStatusBanner, PushNotificationManager, PwaInstallPrompt
│   │   └── ui/StatusBadge.js
│   └── app/
│       ├── page.js, gallery/page.js
│       ├── api/                    # 15 API routes (auth, admin, chat, push, health)
│       ├── login/, register/, forgot-password/, reset-password/
│       ├── dashboard/              # Member portal (11 routes)
│       └── admin/                  # Admin portal (6 routes)
├── scripts/load-test.mjs           # 300-user performance, stress & spike benchmark
├── tests/
│   ├── unit/core.test.mjs          # Node unit tests (rate limit, RBAC, formatters)
│   └── e2e.spec.js                 # Playwright E2E test suite
├── .github/workflows/ci.yml        # GitHub Actions CI pipeline
├── vercel.json                     # Serverless function maxDuration config
└── playwright.config.mjs
```
