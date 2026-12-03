# Test Plan — PSSMx Expols Alumni Platform

**Version:** 1.0  
**Date:** December 2, 2026  

---

## 1. Objectives
Verify that the PSSMx Expols platform compiles cleanly as a production Next.js application, renders all public and authentication routes accurately across desktop and mobile viewports, and enforces security, financial integrity, and historical migration rules.

## 2. Scope
- **In Scope (Automated in Current Environment):**
  - Production build & static/dynamic route compilation (`npm run build`).
  - End-to-end browser verification via Playwright (`tests/e2e.spec.js`) covering:
    - Landing page branding, real photography, About Us, stats, and contact info.
    - Public gallery category filtering and fullscreen lightbox navigation.
    - Registration form fields and locked `2014` graduation set.
    - Login, Forgot Password, and invalid invitation token handling.
    - Removal verification for `/claim-account` and `/admin/import` and backend `401` enforcement on `/api/admin/financial-reports`.
    - Mobile responsiveness (`375x812` viewport horizontal overflow check).
- **In Scope (Staging / Live Supabase Verification Checklist):**
  - Live Supabase Auth signup/login/invite flows, RLS enforcement, multi-month receipt uploads, admin payment approval/rejection RPCs, opening balance & financial entry flows, and Realtime chat (requires configured `.env.local` pointing to a live Supabase project with `001..005` migrations applied).

## 3. Test Environment & Tooling
- **OS:** Windows
- **Runtime:** Node.js `v24.20.0`, npm `11.19.0`
- **Framework:** Next.js `15.5.29` (`npm run start`)
- **Test Runner:** `@playwright/test` with headless Chromium (`playwright.config.mjs`)

## 4. Entry & Exit Criteria
- **Entry Criteria:** All application code, SQL migrations, and assets in `public/images/` committed; `npm install` completed.
- **Exit Criteria:** `npm run build` exits with code `0` across all routes; 100% of Playwright E2E tests pass with zero horizontal overflow on mobile.
