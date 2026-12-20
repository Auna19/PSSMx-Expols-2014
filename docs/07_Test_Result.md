# Test Result Log — PSSMx Expols Alumni Platform

**Date:** December 19, 2026  

---

## 1. ESLint Verification (`npm run lint`)
- **Command:** `npm run lint` (`.eslintrc.json` extending `next/core-web-vitals`)
- **Exit Code:** `0`
- **Results:** **0 errors** (7 non-blocking warnings: 6 `react-hooks/exhaustive-deps` and 1 `@next/next/no-page-custom-font` in `layout.js`).

---

## 2. Production Build Result (`npm run build`)
- **Command:** `npm run build`
- **Exit Code:** `0`
- **Output Summary:**
  - Compiled cleanly in `41s` (`Generating static pages (45/45)`).
  - `/`, `/gallery`, and `/privacy` configured with `30s` ISR revalidation; First Load JS shared by all: `103 kB`.
  - Middleware size: `95.5 kB`.

---

## 3. Node Unit Test Suite (`npm run test:unit`)
- **Command:** `npm run test:unit`
- **Exit Code:** `0`
- **Results (18/18 Passed across 6 suites in `1.44s`):**
  - **Rate Limiter (`3/3`):** Priority IP header extraction (`x-vercel-forwarded-for`, `cf-connecting-ip`, `x-real-ip`, `x-forwarded-for`), sliding-window limit & key isolation, `checkRateLimitAsync` fallback.
  - **RBAC, Constants & Upload Validation (`7/7`):** `super_admin` / `admin` / `finance_officer` / `member` matrix & overrides, `300 KB` upload boundary, multi-year July 2026 `₦1,000` schedule, 36 Nigerian states + FCT + Diaspora, complete Official Bank Account fields (`account_name` + `secretariat@expols.com.ng`).
  - **Formatters & Report Builders (`3/3`):** Naira currency, date/date-time safety, report period labels & deterministic `.xlsx`/`.pdf` filenames.
  - **Directory Privacy & Notification Preferences (`2/2`):** Privacy toggle merging & field enforcement, notification preferences gating across announcements, chat, payments, reminders, and security alerts.
  - **Email Templates & Plain-Text Mailer (`2/2`):** HTML escaping across all 6 templates (`invitationEmail`, `welcomeMemberEmail`, `paymentApprovedEmail`, `paymentRejectedEmail`, `announcementEmail`, `accountSetupEmail`), plain-text invitation builder & HTML entity decoding.
  - **Client Image Compression Guards (`1/1`):** Safe pass-through for `null`, non-image, GIF, and already-small files in Node/SSR.

---

## 4. Playwright E2E Test Execution (`npx playwright test --reporter=line`)
- **Command:** `$env:NODE_OPTIONS='--dns-result-order=ipv4first'; npx playwright test --reporter=line`
- **Exit Code:** `0`
- **Results (17/17 Passed in `1.4m` — 0 Failed, 0 Flakes, 0 Retries):**
  - `ok 1` Landing page renders official branding, real photos, about us, and highlights
  - `ok 2` Public gallery category filters and fullscreen lightbox work *(verified exact filter buttons + `ArrowRight` & `Escape` keyboard navigation)*
  - `ok 3` Registration page renders all required alumni fields and locks set to 2014
  - `ok 4` Login and Forgot Password pages load cleanly
  - `ok 5` Mobile responsiveness check has no horizontal overflow on landing page
  - `ok 6` Data Import and Claim Imported Accounts are completely removed
  - `ok 7` Invalid invitation token shows clear error on registration page
  - `ok 8` Financial reports API enforces authentication on the backend
  - `ok 9` PWA manifest, service worker, and Android Digital Asset Links (`/.well-known/assetlinks.json`) are served properly
  - `ok 10` Security headers and unauthenticated API protections are active across 22 protected endpoints
  - `ok 11` Health endpoint (`GET`, `HEAD`, `?deep=1`) and `/offline.html` fallback page are served properly
  - `ok 12` Protected dashboard and admin routes redirect unauthenticated users to `/login`
  - `ok 13` Registration validates minimum password length, password match, and autocomplete hygiene
  - `ok 14` Invitation validation API rejects missing and invalid tokens cleanly
  - `ok 15` Reset password page loads cleanly and mobile public/auth routes (including `/privacy`) have zero horizontal overflow
  - `ok 16` Network fallback shows red retrying notification offline and green restored notification online on web and Android viewport (`360×780`)
  - `ok 17` Multi-screen responsiveness (`360px`, `390px`, `768px`, `1440px`) and modal z-index stacking above sticky header

---

## 5. 300-User Performance, Stress & Spike Test Results (`npm run test:load`)
- **Target:** `http://localhost:3000` (`/`, `/gallery`, `/login`, `/register`, `/api/health`)
- **Results (2,933 / 2,933 Passed — 0.00% Errors):**
  - **Performance (50 concurrent VUs, 6.20s):** `574/574` HTTP 200, `92.6 RPS`, `p50: 448 ms`, `p95: 1,081 ms`
  - **Stress Ramp (150 concurrent VUs, 6.50s):** `1,071/1,071` HTTP 200, `164.7 RPS`, `p50: 957 ms`, `p95: 1,425 ms`
  - **Stress Peak (300 concurrent VUs, 7.11s):** `988/988` HTTP 200, `138.9 RPS`, `p50: 1,897 ms`, `p95: 4,820 ms`
  - **Spike (300 simultaneous requests, 1.69s):** `300/300` HTTP 200, `177.8 RPS`, `p50: 1,585 ms`, `p95: 1,671 ms`
