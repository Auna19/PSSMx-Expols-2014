# Technical Architecture Document — PSSMx Expols

**Stack:** Next.js 15 (App Router, JavaScript), React 19, Tailwind CSS v4, Supabase (PostgreSQL, Auth, Storage, Realtime)  
**Date:** December 2, 2026  

---

## 1. System Architecture Overview
PSSMx Expols is a full-stack web application built with **Next.js 15 (JavaScript)** and **Supabase**:
- **Frontend & SSR:** Next.js App Router (`src/app/`) with Server Components for public CMS/gallery fetching (`src/lib/site-data.js`) and Client Components for interactive dashboards, charts (`recharts`), and spreadsheet processing (`xlsx`).
- **Middleware (`src/middleware.js`):** Refreshes Supabase Auth cookies on each request and redirects unauthenticated users away from `/dashboard/*` and `/admin/*` to `/login`.
- **Database & Security:** PostgreSQL on Supabase with Row Level Security (RLS) enabled across all 25 tables, enforced via helper functions (`current_profile_id()`, `current_user_role()`, `is_admin()`, `is_finance_or_admin()`).
- **Server-Side Admin API:** `/api/auth/lookup-imported` uses `createAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`) to safely look up unclaimed imported profiles without exposing full member tables to unauthenticated users.

---

## 2. Database Schema (`supabase/migrations/`)

| Migration File | Purpose |
| :--- | :--- |
| `001_schema.sql` | Creates 25 tables with foreign keys, `UNIQUE(member_id, year, month)` on `contribution_months`, indexes, and check constraints. |
| `002_rls_and_functions.sql` | Enables RLS, defines role policies, and creates atomic RPCs (`get_public_stats`, `get_financial_summary`, `approve_payment_submission`, `reject_payment_submission`, `claim_imported_profile`, `rollback_migration_batch`). |
| `003_storage_and_realtime.sql` | Provisions buckets (`avatars`, `gallery`, `receipts`, `documents`, `chat-attachments`), storage RLS, and enables Realtime on `messages`, `notifications`, `chat_groups`. |
| `004_seed_initial_data.sql` | Seeds default `site_settings`, 6 `gallery_categories`, 5 authentic `gallery` photos, and 4 default `chat_groups`. |

### Key Architectural Guarantees
1. **Unclaimed Imported Profiles:** `profiles.user_id` is nullable (`ON DELETE SET NULL`) so historical members can be imported before they register, then linked via `claim_imported_profile()`.
2. **Double-Count Prevention:** `financial_transactions.included_in_opening_balance` (boolean) ensures historical contributions already reflected in `opening_balances` are excluded from `get_financial_summary()` cash balance calculations.
3. **Self-Approval Prevention:** `approve_payment_submission()` explicitly rejects any attempt where `v_sub.member_id = v_admin_id`.
4. **Atomic Rollback:** `rollback_migration_batch(p_batch_id)` removes dependent `financial_transactions`, `contribution_months`, `contributions`, `expenses`, and unclaimed `profiles` tied to that batch and logs the rollback in `audit_logs`.

---

## 3. Project Structure
```text
├── public/images/                  # Official crest & school photographs
├── supabase/migrations/            # 001..004 SQL migrations
├── src/
│   ├── middleware.js               # Session refresh & route protection
│   ├── lib/
│   │   ├── constants.js            # Dues constants, Nigerian states, defaults
│   │   ├── formatters.js           # Naira, date, CSV/Excel/PDF exports
│   │   ├── migration-helpers.js    # XLSX/CSV parser, templates, matchers
│   │   ├── site-data.js            # Server-side public CMS/gallery loader
│   │   └── supabase/               # client.js, server.js, admin.js
│   ├── components/
│   │   ├── layout/DashboardShell.js
│   │   ├── providers/ProfileProvider.js
│   │   ├── public/                 # PublicNav, PublicFooter, GallerySection
│   │   └── ui/StatusBadge.js
│   └── app/
│       ├── page.js, gallery/page.js
│       ├── login/, register/, forgot-password/, reset-password/, claim-account/
│       ├── api/auth/lookup-imported/route.js
│       ├── dashboard/              # Member portal (11 routes)
│       └── admin/                  # Admin portal (7 routes)
├── tests/e2e.spec.js               # Playwright E2E test suite
└── playwright.config.mjs
```
