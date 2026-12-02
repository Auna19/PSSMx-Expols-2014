# Bugsheet — PSSMx Expols Alumni Platform

**Date:** December 2, 2026  

| Bug ID | Severity | Area | Description | Root Cause | Resolution | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| BUG-001 | High | Build / Module Resolution | `Module not found: Can't resolve '@/lib/supabase/client'` during `npm run build`. | `jsconfig.json` with `@/* -> ./src/*` path alias was not yet created. | Created `jsconfig.json` mapping `@/*` to `./src/*`. | **Resolved & Verified** |
| BUG-002 | High | Build / Fonts | `next/font` failed with `getaddrinfo ENOTFOUND fonts.googleapis.com` in offline build environment. | `next/font/google` requires build-time network access to Google Fonts. | Replaced `next/font/google` in `src/app/layout.js` with standard `<link>` stylesheet tags and updated `--font-sans` in `src/app/globals.css`. | **Resolved & Verified** |
| BUG-003 | Medium | UI / Mobile Responsiveness | `documentElement.scrollWidth > clientWidth` on `375x812` mobile viewport on `/`. | Missing `overflow-x-hidden` constraint at root `html`/`body` level. | Added `overflow-x: hidden` on `html` in `src/app/globals.css` and `overflow-x-hidden` on `body` in `src/app/layout.js`. Verified with Playwright mobile test. | **Resolved & Verified** |
| BUG-004 | Low | E2E Test Suite | Playwright strict-mode errors on `img[src="/images/pss-gate.jpg"]` and `getByText('Registered Members')`. | Image appeared in both Hero and Gallery Preview; text substring matched both stat label and Core Values description. | Updated `tests/e2e.spec.js` to use `.first()` and `{ exact: true }`. | **Resolved & Verified** |
