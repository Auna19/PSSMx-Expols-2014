# Test Result Log — PSSMx Expols Alumni Platform

**Date:** December 2, 2026  

---

## 1. Production Build Result (`npm run build`)
- **Command:** `npm run build`
- **Exit Code:** `0`
- **Output Summary:**
  - `Compiled successfully in 20.4s` (final build after mobile overflow fix; initial clean build `12.2s`)
  - `Generating static pages (27/27)`
  - Routes built: `/`, `/_not-found`, `/admin`, `/admin/content`, `/admin/expenses`, `/admin/gallery`, `/admin/import`, `/admin/members`, `/admin/payments`, `/api/auth/lookup-imported`, `/claim-account`, `/dashboard`, `/dashboard/announcements`, `/dashboard/chat`, `/dashboard/contributions`, `/dashboard/directory`, `/dashboard/documents`, `/dashboard/events`, `/dashboard/financials`, `/dashboard/gallery`, `/dashboard/profile`, `/dashboard/settings`, `/forgot-password`, `/gallery`, `/login`, `/register`, `/reset-password`.
  - Middleware size: `95.5 kB`

---

## 2. Playwright E2E Test Execution (`npx playwright test`)

### Run 1 (Initial — Failed 2/5)
- `x` `Landing page renders official branding, real photos, about us, and highlights` — strict mode violation on `img[src="/images/pss-gate.jpg"]` (2 matches: hero + gallery preview).
- `ok` `Public gallery category filters and fullscreen lightbox work` (`6.8s`)
- `ok` `Registration page renders all required alumni fields and locks set to 2014` (`2.7s`)
- `ok` `Login, Forgot Password, and Claim Account pages load cleanly` (`4.6s`)
- `x` `Mobile responsiveness check has no horizontal overflow on landing page` (`2.4s`) — `scrollWidth > clientWidth` was `true`.

### Run 2 (After Overflow Fix — Failed 1/5)
- `x` `Landing page renders official branding...` — strict mode violation on `getByText('Registered Members')` (2 matches).
- `ok` `Public gallery category filters and fullscreen lightbox work` (`2.9s`)
- `ok` `Registration page renders all required alumni fields and locks set to 2014` (`9.0s`)
- `ok` `Login, Forgot Password, and Claim Account pages load cleanly` (`2.2s`)
- `ok` `Mobile responsiveness check has no horizontal overflow on landing page` (`1.7s`) — **Fixed & Passed!**

### Run 3 (Final — Passed 5/5)
- **Command:** `npx playwright test`
- **Exit Code:** `0`
- **Duration:** `20.7s` (1 worker, headless Chromium)
  - `ok 1` Landing page renders official branding, real photos, about us, and highlights (`4.0s`)
  - `ok 2` Public gallery category filters and fullscreen lightbox work (`2.2s`)
  - `ok 3` Registration page renders all required alumni fields and locks set to 2014 (`1.5s`)
  - `ok 4` Login, Forgot Password, and Claim Account pages load cleanly (`2.6s`)
  - `ok 5` Mobile responsiveness check has no horizontal overflow on landing page (`1.8s`)
