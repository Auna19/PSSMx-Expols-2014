# Test Cases — PSSMx Expols Alumni Platform

**Document ID:** TC-PSSMX-2014-02  
**Date:** December 12, 2026  

---

## 1. Public Landing Page, Gallery & Accessibility
| ID | Scenario | Layer | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-PUB-01 | Landing Page Branding, Assets & Landmarks | Playwright E2E | Navigate to `/` | Official crests (`logo-expols.png`, `logo-pss.jpg`), hero headline, `pss-gate.jpg`, `pss-parade.jpg`, `pss-class-ss1c.jpg`, `<main id="main-content">`, and `Skip to main content` link render visibly. |
| TC-PUB-02 | Real Financial & Alumni Statistics Display | Playwright E2E | Inspect Alumni Highlights on `/` | `Registered Members`, `Current Available Balance`, `Community Activities`, and `Years of Friendship` render from DB/fallback without fabricated numbers. |
| TC-PUB-03 | Gallery Category Filtering | Playwright E2E | Navigate to `/gallery`, click `School Days`, then `All Memories` | Only matching category items display; `All Memories` restores all items. |
| TC-PUB-04 | Gallery Fullscreen Lightbox | Playwright E2E | Click first photo on `/gallery`, click `Next image`, click `Close` | Lightbox opens showing dynamic counter (`1 / N`), advances to `2 / N`, and closes cleanly. |
| TC-PUB-05 | Multi-Route Mobile Responsiveness | Playwright E2E | Resize viewport to `375×812` & `360×780`, load `/`, `/gallery`, `/login`, `/register` | `documentElement.scrollWidth <= documentElement.clientWidth` (zero horizontal overflow across all public & auth routes). |
| TC-PUB-06 | Legacy Data Import / Claim Removal | Playwright E2E | Visit `/claim-account`, `/admin/import`, `/login`, `/register` | `/claim-account` returns `404`; `/admin/import` redirects to `/login`; zero `"Claim Imported"` references anywhere. |
| TC-CMS-01 | Admin Website Content — Official Bank Account Name | Node Unit + Playwright E2E + Live UAT | Open `/admin/content` → Contact & Official Bank Account; edit `Bank Name`, `Account Name`, `Account Number` and save; inspect `/` and `/dashboard/contributions` | `Account Name` field saves to `site_settings.contact.account_name` and displays accurately alongside `Bank Name` and `Account Number` on the Landing Page and Contributions page. |

---

## 2. Authentication, Registration & Account Lifecycle
| ID | Scenario | Layer | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-AUTH-01 | Protected Route Redirect Matrix | Playwright E2E | Visit `/dashboard`, `/dashboard/chat`, `/dashboard/contributions`, `/dashboard/financials`, `/admin`, `/admin/members`, `/admin/payments`, `/admin/expenses` unauthenticated | Middleware redirects every protected route to `/login`. |
| TC-AUTH-02 | Registration Fields, 2014 Lock & Client Validation | Playwright E2E | Open `/register`, verify `Graduation Set` readonly `2014`; submit `<8`-char password or mismatched confirm password | Blocks submission and shows clear inline error (`at least 8 characters` / `Passwords do not match`). |
| TC-AUTH-03 | Invalid / Missing Invitation Token | Playwright E2E | Open `/register?invite=invalid-token-123` and `GET /api/auth/validate-invitation` without token | Registration shows invalid/expired error; API returns `400` without token and `404`/`400` for invalid token. |
| TC-AUTH-04 | Login, Forgot Password & Reset Password Pages | Playwright E2E | Load `/login`, `/forgot-password`, `/reset-password` | All pages render cleanly with `Back to Home` / form controls and no runtime errors. |
| TC-AUTH-05 | Duplicate Email & Takeover Prevention | Live Supabase UAT | Register with an existing active email without a valid unused invite token | `POST /api/auth/signup` returns `409 Conflict` without overwriting existing auth credentials. |
| TC-AUTH-06 | Admin Member Lifecycle (Suspend, Restore, Delete) | Live Supabase UAT | Admin suspends/restores member; Super Admin deletes member with reason + email confirmation | Auth user banned/unbanned; `account_status_history` and `audit_logs` recorded; Super Admin delete redacts PII while preserving financial history. |

---

## 3. Contributions, Receipts & Payment Verification
| ID | Scenario | Layer | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-PAY-01 | Dues Schedule & 300 KB Upload Boundary | Node Unit | Call `generateContributionMonths(2026, 12)` and `validateUploadFile` at `200 KB`, `300 KB`, `301 KB` | Schedule starts `2026-07` at `₦1,000/month`; `<= 300 KB` passes and `> 300 KB` rejects with clear error. |
| TC-PAY-02 | Official Bank Account Card & Auto-Compression | Live Supabase UAT | Open `/dashboard/contributions`, click `Copy Account Number`, select `5 Months`, upload a `>1 MB` receipt photo | Account number copies with toast; Total updates to `₦5,000`; image auto-compresses under `300 KB` and uploads cleanly. |
| TC-PAY-03 | Block Cleared / Pending Months | Live Supabase UAT | Attempt to select an already `Cleared` or `Pending` month in Submit Payment modal | Already cleared/pending months are excluded from selection. |
| TC-PAY-04 | Admin Payment Approval & Self-Approval Block | Live Supabase UAT | Admin approves member payment; Admin attempts to approve own payment | Member payment marks `approved` + months `cleared` + ledger income recorded; self-approval raises DB RPC exception. |
| TC-PAY-05 | Payment Rejection Rollback | Live Supabase UAT | Admin clicks `Reject` with reason on a pending submission | Submission marked `rejected`; months revert from `pending`; balance unchanged. |

---

## 4. Financial Management, Transparency & Exports
| ID | Scenario | Layer | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-FIN-01 | Currency, Date & Report Filename Formatters | Node Unit | Call `formatNaira`, `formatDate`, `formatReportPeriodLabel`, `buildContributionReportFilename` | Accurate `₦` formatting, `"Unspecified"` for null dates, and deterministic `.xlsx`/`.pdf` filenames. |
| TC-FIN-02 | Set & Correct Opening Balance | Live Supabase UAT | Super Admin sets and corrects Opening Balance in `/admin/expenses` | `get_financial_summary()` updates once without double-counting; corrections require reason and log audit trail. |
| TC-FIN-03 | Add Financial Entry (Income / Expense) | Live Supabase UAT | Admin adds Income/Expense entry and confirms summary | Ledger balance updates accurately; audit log records actor and timestamp. |
| TC-FIN-04 | Date-Range Report & Lazy-Loaded Excel/PDF Exports | Live Supabase UAT | Filter `Financial Reports` by date range; click `Export Excel` and `Export PDF` | Multi-sheet `.xlsx` (`Contribution Summary` + `Detailed Transactions`) and branded `.pdf` download cleanly via lazy-loaded chunks. |
| TC-FIN-05 | Member Financial Transparency (`/dashboard/financials`) | Live Supabase UAT | Member opens `/dashboard/financials` on desktop and mobile | Sees Opening Balance, Approved Income, Expenses, Current Balance, compact Naira Y-axis chart (`₦50k`), and horizontally scrollable tables without seeing private receipts. |

---

## 5. Community Directory, Chat, Voice Notes, DMs & Push
| ID | Scenario | Layer | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-CHAT-01 | Real-Time Channels, Unread Badges & >150 Pagination | Live Supabase UAT | Send messages/images in channel; switch channels; exceed 150 messages | Unread badge increments/clears; latest 150 messages always load (`descending` + reverse); uploaded images render with signed URLs. |
| TC-CHAT-02 | Voice Note Record, Pause, Preview, Play & Delete | Live Supabase UAT | Record voice note, pause/resume, stop, preview, send, play on Web & Android, then delete | Audio plays cleanly (`media-src` CSP); deleting clears audio & storage file for all users and shows `"This message was removed."`. |
| TC-CHAT-03 | 1-to-1 Direct Messages & Participant Isolation | Live Supabase UAT | Start DM from Alumni Directory or Chat; verify non-participant cannot access `GET`/`POST /api/chat/dm` or `/api/chat/message` | Both participants send/receive DMs in real time; non-participants receive `403 Forbidden`. |
| TC-CHAT-04 | Super Admin Channel Edit & Delete | Live Supabase UAT | Super Admin edits channel name/description and deletes custom channel | Changes persist and propagate; non-Super Admins receive `403 Forbidden`. |
| TC-CHAT-05 | Batched Web Push Notifications | Live Supabase UAT | Post announcement or chat/DM message with Android PWA push enabled | Subscribed devices receive push notification; clicking routes to same-origin target URL; non-members blocked from triggering push (`403`). |
| TC-SET-01 | Alumni Directory Privacy Auto-Save & Enforcement | Node Unit + Live UAT | Open `/dashboard/settings`, toggle `show_phone`, `show_whatsapp`, `show_email`, `show_location`, `show_occupation`; inspect `/dashboard/directory` | Each toggle auto-saves immediately to `profiles.privacy_settings` with toast feedback (rolls back on error) and immediately hides/shows fields (and location filters) in Alumni Directory. |
| TC-SET-02 | Notification Preferences Auto-Save & Delivery Filter | Node Unit + Live UAT | Open `/dashboard/settings`, toggle `email_announcements`, `in_app_chat`, `email_payments`, `contribution_reminders` | Each toggle auto-saves to `profiles.notification_preferences`; disabled categories are filtered out by `/api/push/notify` and live `DashboardShell` toasts/alerts (security alerts always deliver). |

---

## 6. Security, RBAC, Rate Limiting & RLS
| ID | Scenario | Layer | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-SEC-01 | HTTP Security Headers & CSP | Playwright E2E | Inspect headers on `GET /` | `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `CSP` with `frame-ancestors 'none'` and `media-src 'self' https://*.supabase.co blob: data:`. |
| TC-SEC-02 | Full Unauthenticated API Auth Matrix (16 Endpoints) | Playwright E2E | Call all `/api/admin/*`, `/api/chat/*`, `/api/push/*`, and `/api/auth/register-profile` without a session | Every endpoint returns `401` or `403`. |
| TC-SEC-03 | RBAC Permission Matrix (`super_admin`, `admin`, `finance_officer`, `member`) | Node Unit | Test `canUserPerform` across all roles, actions, and custom permission overrides | Only `super_admin` can `delete_member`; `member` denied all admin actions; `admin`/`finance_officer` respect default and explicit overrides. |
| TC-SEC-04 | Sliding-Window & Distributed Async Rate Limiter | Node Unit | Call `getClientIp`, `checkRateLimit`, and `checkRateLimitAsync` up to and past limit | Extracts first IP cleanly; allows up to `limit`, blocks with `allowed: false` and `retryAfterSeconds >= 1`; `checkRateLimitAsync` falls back cleanly when Upstash env vars are unset. |
| TC-SEC-05 | Database RLS & Trigger Hardening (`008`) | Live Supabase UAT | Attempt non-admin `profiles.account_status` update, joining private DM via client SDK, or inserting forged `notifications`/`audit_logs` | All unauthorized mutations rejected by PostgreSQL RLS policies and `trg_prevent_profile_self_escalation`. |

---

## 7. PWA, Health Endpoint & Network Fallback
| ID | Scenario | Layer | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-PWA-01 | Manifest, Service Worker & Offline Page | Playwright E2E | `GET /manifest.webmanifest`, `GET /sw.js`, `GET /offline.html` | All return `200`; manifest has `short_name: "PSSMx Expols"` and `display: "standalone"`. |
| TC-PWA-02 | Health Endpoint (`GET`, `HEAD`, `?deep=1`) | Playwright E2E | Call `GET /api/health`, `HEAD /api/health`, `GET /api/health?deep=1` | `GET` returns `200 { ok: true }` with `Cache-Control: no-store`; `HEAD` returns `200`; `?deep=1` reports `db` status (`ok` or `skipped`). |
| TC-PWA-03 | Offline Red Retrying & Online Green Restored Banner | Playwright E2E | Toggle `context.setOffline(true)` → `false` on Desktop (`1280×720`) and Android (`360×780`) | Shows red (`bg-red-600`) `"No network connection"` + `"Retrying..."` banner when offline; transitions to green (`bg-emerald-600`) `"Network restored"` when online and auto-dismisses; zero mobile overflow. |

---

## 8. Performance, Stress & Spike (300-User Scale)
| ID | Scenario | Layer | Steps | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| TC-PERF-01 | 50 / 150 / 300 Concurrent VU Load & 300-Hit Spike | Load Test (`npm run test:load`) | Run `scripts/load-test.mjs` against production build (`npm run start`) | `0.00%` error rate across all 4 phases (`>= 2,500` requests, HTTP `200` only, exit code `0`). |
