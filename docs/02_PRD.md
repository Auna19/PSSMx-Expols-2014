# Product Requirements Document (PRD) — PSSMx Expols

**Product Name:** PSSMx Expols Alumni Platform  
**Institution:** Police Secondary School, Minna (2014 Graduating Set)  
**Version:** 1.0  
**Date:** December 2, 2026  

---

## 1. Executive Summary
PSSMx Expols is the official digital community, membership management, contribution tracking, financial transparency, and communication platform for the 2014 graduating set of Police Secondary School, Minna. Because the association has been collecting monthly dues (₦1,000/month) manually since **July 2026**, a core requirement of the platform is migrating historical member, contribution, expense, and opening balance records without losing history or double-counting funds.

---

## 2. User Personas & Roles
| Role | Key Capabilities |
| :--- | :--- |
| **Public Visitor** | View landing page, About Us, public gallery, real-time aggregate highlights, and register or claim an imported account. |
| **Member** | Track monthly contributions (July 2026+), submit multi-month payment receipts, view transparent financial ledger, search Alumni Directory, participate in real-time chat, share/download documents, RSVP to events, manage profile & privacy. |
| **Finance Officer** | All Member capabilities plus payment verification (approve/reject/request resubmission), expense recording, opening balance management, and CSV/Excel/PDF financial exports. |
| **Admin** | All Finance Officer capabilities plus member management (approve, suspend, restore), gallery management, website content management, and Data Import & Migration. |
| **Super Admin** | Full platform access including assigning administrative roles and rolling back migration batches. |

---

## 3. Functional Requirements

### FR-1: Public Landing Page & Gallery
- Display official PSSMx Expols crest and authentic school/alumni photos.
- Display real database-driven statistics (`Registered Members`, `Total Approved Contributions`, `Community Activities`, `Years of Friendship`) — never fabricated.
- Editable Story, Mission, Vision, Values, Hero, Contact, and Footer content via Admin CMS.
- Interactive gallery with 6 categories (`School Days`, `Class Memories`, `Graduation`, `Alumni Gatherings`, `Reunions`, `Other Memories`) and fullscreen lightbox.

### FR-2: Authentication, Registration & Account Claiming
- 19-field registration form with `graduation_set` locked to `2014` and optional profile photograph.
- Configurable registration mode: `open` (instant access) or `approval_required`.
- Duplicate prevention on email/phone; redirect/prompt to `/claim-account` if an imported unclaimed profile matches.
- Secure account claiming (`/claim-account`) linking imported historical records to a new login without duplicating member profiles.

### FR-3: Contribution & Payment Management
- Fixed monthly due of **₦1,000** starting **July 2026**.
- Year-based monthly tracker displaying `Cleared`, `Pending`, `Rejected`, or `Not Paid`.
- Imported historical payments appear as `Cleared` without requiring receipt re-upload.
- Multi-month payment submission (1, 5, 10, 12, or custom outstanding months), blocking already cleared or pending months, with image/PDF receipt upload.
- Members cannot approve their own payments.

### FR-4: Historical Data Import & Migration Centre
- Dedicated `/admin/import` module supporting `.xlsx` and `.csv` files with downloadable sample templates.
- **Member Import:** Preview, validation, duplicate detection (`Skip` or `Update`).
- **Historical Contribution Import (9-step workflow):** Supports both **Format 1 (Monthly Columns)** and **Format 2 (Transaction Records)**, column mapping, member matching (ID, Email, Phone, manual Name fallback — never auto-merging on similar names), validation, pre-import summary, `included_in_opening_balance` flag, batch ID tracking, downloadable error report, and safe batch rollback.
- **Opening Balance & Reconciliation:** Record verified opening balance as of an effective date and compare computed ledger balance against supplied bank balance.

### FR-5: Financial Management & Transparency
- Consistent ledger formula:
  `Current Balance = Opening Balance + Total Income After Opening Date − Total Expenses After Opening Date`
- Rejected/pending submissions do not affect financial balances.
- All authenticated members can view financial summaries, approved income, and expenses while private payment receipts remain restricted to the uploader and finance/admin roles.
- Admin exports in CSV, Excel (`.xlsx`), and PDF.

### FR-6: Community Directory, Real-Time Chat & Collaboration
- Searchable Alumni Directory respecting per-member privacy toggles.
- Real-time community chat (`PSSMx Expols – 2014 General Community` + custom/committee/admin channels) with presence, typing indicators, replies, attachments, and moderation.
- Document sharing, announcements, events with RSVP, and real-time notifications.
