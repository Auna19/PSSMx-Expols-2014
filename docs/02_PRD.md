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
| **Public Visitor** | View landing page, About Us, public gallery, real-time aggregate highlights, and register (or accept an invitation link). |
| **Member** | Track monthly contributions (July 2026+), submit multi-month payment receipts, view transparent financial ledger, search Alumni Directory, participate in real-time chat, share/download documents, RSVP to events, manage profile & privacy. |
| **Finance Officer** | All Member capabilities plus payment verification, expense recording, financial reports, and CSV/Excel/PDF exports (plus Opening Balance / Additional Income if explicitly authorised). |
| **Admin** | Member management (approve, invite, create, suspend, restore within assigned permissions), gallery management, website content management, and authorised financial actions. |
| **Super Admin** | Full platform access including assigning administrative roles and granular permissions, correcting opening balances, and permanently deleting member accounts (with financial record preservation). |

---

## 3. Functional Requirements

### FR-1: Public Landing Page & Gallery
- Display official PSSMx Expols crest and authentic school/alumni photos.
- Display real database-driven statistics (`Registered Members`, `Total Approved Contributions`, `Community Activities`, `Years of Friendship`) — never fabricated.
- Editable Story, Mission, Vision, Values, Hero, Contact, and Footer content via Admin CMS.
- Interactive gallery with 6 categories (`School Days`, `Class Memories`, `Graduation`, `Alumni Gatherings`, `Reunions`, `Other Memories`) and fullscreen lightbox.

### FR-2: Authentication, Registration, Invitations & Admin Account Creation
- 19-field registration form with `graduation_set` locked to `2014` and optional profile photograph.
- Configurable registration mode: `open` (instant access) or `approval_required`.
- Single-use expiring member invitations (`/register?invite=TOKEN`) with pre-filled verified email and Resend/Revoke management.
- Administrator-created member accounts generating a secure password setup link without plaintext passwords.
- Account suspension (blocks login, preserves data), restoration, and Super Admin-only deletion (revokes auth and anonymises PII while preserving financial history).

### FR-3: Contribution & Payment Management
- Fixed monthly due of **₦1,000** starting **July 2026**.
- Year-based monthly tracker displaying `Cleared`, `Pending`, `Rejected`, or `Not Paid`.
- Imported historical payments appear as `Cleared` without requiring receipt re-upload.
- Multi-month payment submission (1, 5, 10, 12, or custom outstanding months), blocking already cleared or pending months, with image/PDF receipt upload.
- Members cannot approve their own payments.

### FR-4: Opening Balance, Financial Adjustments & Detailed Reporting
- **Opening Balance:** Authorised officers can set the association's starting funds once; Super Admin can record audited corrections.
- **Add Financial Entry:** Record Additional Funds / Income or Expenses across 8 categories with a confirmation summary step and audit trail.
- **Financial Reports:** Tabbed reporting under `/admin/expenses` displaying approved member contributions filtered by actual payment date, grouped member summaries, detailed transactions, and multi-sheet Excel, CSV, and print-ready PDF exports.

### FR-5: Financial Management & Transparency
- Consistent ledger formula:
  `Current Available Balance = Opening Balance + Approved Contribution Income + Other Recorded Income − Total Recorded Expenses`
- Rejected/pending submissions do not affect financial balances.
- All authenticated members can view financial summaries, approved income, and expenses while private payment receipts remain restricted to the uploader and finance/admin roles.
- Admin exports in CSV, Excel (`.xlsx`), and PDF.

### FR-6: Community Directory, Real-Time Chat, Voice Notes, Direct Messages & Push Alerts
- Searchable Alumni Directory respecting per-member privacy toggles, with a direct **Send Private Message** action.
- Real-time community chat (`PSSMx Expols – 2014 General Community` + custom/committee/admin channels editable/deletable by Super Admin) with live unread count badges and 1-to-1 Private Direct Messages between any active alumni.
- Supports presence, typing indicators, replies, image/file attachments, **Voice Note recording** (Pause, Resume, Stop, Cancel, Preview, Play), and full message/media deletion (`"This message was removed."`) for all users.
- Installable Android PWA with Web Push notifications (batched fan-out) for new announcements, community chat, and private messages, plus document sharing, events with RSVP, and a live **Network Fallback** banner (red `"No network connection — Retrying..."` offline / green `"Network restored"` online) with an offline fallback page (`/offline.html`).
