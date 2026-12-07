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
    - PWA manifest (`/manifest.webmanifest`), Service Worker (`/sw.js`), `/api/health`, and `/offline.html`.
    - Network fallback notifications (red `"No network connection — Retrying..."` offline banner and green `"Network restored"` online banner) across desktop (`1280×720`) and Android/mobile (`360×780`) viewports.
    - HTTP security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Content-Security-Policy` with `media-src`) and unauthenticated `401` enforcement across `/api/admin/*`, `/api/chat/*`, and `/api/push/*`.
    - Mobile responsiveness (`375x812` & `360x780` viewport horizontal overflow & composer Send button check).
    - 300-user Performance, Stress (50 → 150 → 300 concurrent VUs), and Spike (300 simultaneous requests) load testing against the production server.
- **In Scope (Staging / Live Supabase Verification Checklist):**
  - Live Supabase Auth signup/login/invite flows, RLS enforcement, multi-month receipt uploads, admin payment approval/rejection RPCs, opening balance & financial entry flows, voice note recording/playback/deletion, 1-to-1 DMs, Android Web Push, and Realtime chat (requires configured `.env.local` pointing to a live Supabase project with `001..007` migrations applied).

## 3. Test Environment & Tooling
- **OS:** Windows
- **Runtime:** Node.js `v24.20.0`, npm `11.19.0`
- **Framework:** Next.js `15.5.29` (`npm run start`)
- **Test Runner:** `@playwright/test` with headless Chromium (`playwright.config.mjs`)

## 4. Entry & Exit Criteria
- **Entry Criteria:** All application code, SQL migrations, and assets in `public/images/` committed; `npm install` completed.
- **Exit Criteria:** `npm run build` exits with code `0` across all routes; 100% of Playwright E2E tests pass with zero horizontal overflow on mobile.
