# Test Cases — PSSMx Expols Alumni Platform

**Document ID:** TC-PSSMX-2014-01  
**Date:** December 2, 2026  

---

## 1. Public Landing Page & Gallery
| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| TC-PUB-01 | Landing Page Branding & Assets | Navigate to `/` | Official crest (`logo-expols.png`), hero headline, `pss-gate.jpg`, `pss-parade.jpg`, and `pss-class-ss1c.jpg` render visibly. |
| TC-PUB-02 | Real Statistics Display | Inspect Alumni Highlights on `/` | `Registered Members`, `Total Approved Contributions`, `Community Activities`, and `Years of Friendship` render from DB/fallback without fabricated numbers. |
| TC-PUB-03 | Gallery Category Filtering | Navigate to `/gallery`, click `School Days`, then `All Memories` | Only matching category items display; `All Memories` restores all items. |
| TC-PUB-04 | Gallery Fullscreen Lightbox | Click a photo on `/gallery`, click `Next image`, click `Close` | Lightbox opens showing `1 / 5`, advances to `2 / 5`, and closes cleanly. |
| TC-PUB-05 | Mobile Viewport Responsiveness | Resize viewport to `375x812`, load `/` | `documentElement.scrollWidth <= documentElement.clientWidth` (no horizontal overflow). |

---

## 2. Authentication & Account Claiming
| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| TC-AUTH-01 | Protected Route Redirect | Visit `/dashboard` or `/admin` unauthenticated | Middleware redirects to `/login`. |
| TC-AUTH-02 | Registration Form Validation | Open `/register`, check fields | All 19 fields present; `Graduation Set` is read-only `2014`; mismatched passwords show error. |
| TC-AUTH-03 | Duplicate Email Prevention | Register with an email belonging to an existing active profile | System blocks duplicate creation with `409 Conflict`. |
| TC-AUTH-04 | Invitation Registration | Open `/register?invite=TOKEN` with valid token | Email is pre-filled and locked; registration marks invitation `accepted`. |
| TC-AUTH-05 | Password Recovery | Open `/forgot-password`, submit email | Supabase recovery email is triggered and confirmation message displays. |

---

## 3. Contributions & Payment Verification
| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| TC-PAY-01 | Multi-Month Selection & Calculation | Open `/dashboard/contributions` → `Submit Payment`, click `5 Months` | 5 outstanding months selected; Total Amount updates to `₦5,000`. |
| TC-PAY-02 | Block Cleared/Pending Months | Attempt to select an already `Cleared` or `Pending` month | Month is excluded from selectable outstanding months list. |
| TC-PAY-03 | Admin Payment Approval | Admin opens `/admin/payments`, previews receipt, clicks `Approve & Clear Months` | `approve_payment_submission` marks submission `approved`, marks months `cleared`, records `financial_transactions` income, notifies member. |
| TC-PAY-04 | Self-Approval Prevention | Admin attempts to approve their own submission | Backend RPC raises exception (`Members cannot approve their own payments`). |
| TC-PAY-05 | Payment Rejection | Admin clicks `Reject` with reason | Submission marked `rejected`; months revert from `pending`; financial balance unchanged. |

---

## 4. Simplified Financial Management & Reporting (`/admin/expenses`)
| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| TC-FIN-01 | Set & Correct Opening Balance | Super Admin clicks `Set Opening Balance`, enters amount/date, saves; then clicks `Correct Opening Balance` | Opening balance updates `get_financial_summary()` once; corrections require reason and log audit trail. |
| TC-FIN-02 | Add Financial Entry (Income / Expense) | Click `Add Financial Entry`, select type, review confirmation summary, confirm | Ledger updates balance, records actor & timestamp, and shows success toast. |
| TC-FIN-03 | Date-Range Contribution Report | Open `Financial Reports` tab, select July–November date range, click `Apply Filter` | Displays approved contributions by payment date, groups multi-month payments per member, excludes pending/rejected. |
| TC-FIN-04 | Multi-Sheet Excel & PDF Export | Click `Export Excel` and `Export PDF` | Excel contains `Contribution Summary` + `Detailed Transactions`; PDF renders logo, summary, and repeating headers. |

---

## 5. Financial Transparency, Directory, Chat & RBAC
| ID | Scenario | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| TC-FIN-01 | Member Financial Visibility | Member opens `/dashboard/financials` | Sees Opening Balance, Approved Income, Expenses, Current Balance, and Recharts chart without seeing private receipts. |
| TC-FIN-02 | Admin Financial Exports | Admin opens `/admin/expenses`, filters dates, clicks `Export CSV/Excel/PDF` | Files download with accurate ledger rows; non-admins cannot access `/admin/expenses`. |
| TC-DIR-01 | Directory Search & Privacy | Search classmate in `/dashboard/directory` | Filters by name/state/location work; hidden email/phone fields respect `privacy_settings`. |
| TC-CHAT-01 | Real-Time Messaging | Send message/attachment in `/dashboard/chat` | Message appears in real time for connected group members; typing & presence update. |
| TC-RBAC-01 | Admin Route Guard | Standard `member` navigates to `/admin` | `AdminGuard` displays `Access Restricted` and blocks all admin actions. |
