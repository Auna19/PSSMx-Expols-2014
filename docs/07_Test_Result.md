# Test Result Log — PSSMx Expols Alumni Platform

**Date:** December 13, 2026  

---

## 1. Production Build Result (`npm run build`)
- **Command:** `npm run build`
- **Exit Code:** `0`
- **Output Summary:**
  - Compiled cleanly in `28.3s` (`Generating static pages (42/42)`).
  - `/` and `/gallery` configured with `30s` ISR revalidation; First Load JS reduced by ~230 kB across `/dashboard/*` and `/admin/*`.
  - Middleware size: `95.5 kB`.

---

## 2. Node Unit Test Suite (`npm run test:unit`)
- **Command:** `npm run test:unit`
- **Exit Code:** `0`
- **Results (12/12 Passed in `1.04s`):**
  - Rate Limiter (`3/3`): IP header extraction, sliding-window limit & key isolation, `checkRateLimitAsync` fallback.
  - RBAC, Constants & Upload Validation (`6/6`): `super_admin` / `admin` / `finance_officer` / `member` matrix & overrides, `300 KB` upload boundary, multi-year July 2026 `₦1,000` schedule, 38 Nigerian states + FCT + Diaspora.
  - Formatters & Report Builders (`3/3`): Naira currency, date/date-time safety, report period labels & deterministic `.xlsx`/`.pdf` filenames.

---

## 3. Playwright E2E Test Execution (`npx playwright test --reporter=line`)
- **Command:** `npx playwright test --reporter=line`
- **Exit Code:** `0`
- **Results (16/16 Passed in `1.2m`):**
  - `ok 1` Landing page renders official branding, real photos, about us, and highlights
  - `ok 2` Public gallery category filters and fullscreen lightbox work
  - `ok 3` Registration page renders all required alumni fields and locks set to 2014
  - `ok 4` Login and Forgot Password pages load cleanly
  - `ok 5` Mobile responsiveness check has no horizontal overflow on landing page
  - `ok 6` Data Import and Claim Imported Accounts are completely removed
  - `ok 7` Invalid invitation token shows clear error on registration page
  - `ok 8` Financial reports API enforces authentication on the backend
  - `ok 9` PWA manifest and service worker are served properly
  - `ok 10` Security headers and unauthenticated admin API protections are active
  - `ok 11` Health endpoint (GET, HEAD, deep) and offline fallback page are served properly
  - `ok 12` Protected dashboard and admin routes redirect unauthenticated users to /login
  - `ok 13` Registration validates minimum password length and password confirmation match
  - `ok 14` Invitation validation API rejects missing and invalid tokens cleanly
  - `ok 15` Reset password page loads cleanly and mobile public/auth routes have zero horizontal overflow
  - `ok 16` Network fallback shows red retrying notification offline and green restored notification online on web and Android viewport

---

## 4. 300-User Performance, Stress & Spike Test Results (`npm run test:load`)
- **Target:** `http://localhost:3000` (`/`, `/gallery`, `/login`, `/register`, `/api/health`)
- **Results (2,933 / 2,933 Passed — 0.00% Errors):**
  - **Performance (50 concurrent VUs, 6.20s):** `574/574` HTTP 200, `92.6 RPS`, `p50: 448 ms`, `p95: 1,081 ms`
  - **Stress Ramp (150 concurrent VUs, 6.50s):** `1,071/1,071` HTTP 200, `164.7 RPS`, `p50: 957 ms`, `p95: 1,425 ms`
  - **Stress Peak (300 concurrent VUs, 7.11s):** `988/988` HTTP 200, `138.9 RPS`, `p50: 1,897 ms`, `p95: 4,820 ms`
  - **Spike (300 simultaneous requests, 1.69s):** `300/300` HTTP 200, `177.8 RPS`, `p50: 1,585 ms`, `p95: 1,671 ms`
