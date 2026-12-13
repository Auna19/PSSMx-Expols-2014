# Operations Runbook — PSSMx Expols (2014 Set)

**Version:** 1.0  
**Last Updated:** December 12, 2026

---

## 1. Pre-Launch Production Checklist (300-Member Scale)
1. **Database Migrations:** Run all 8 SQL migrations (`supabase/migrations/001` through `008_security_and_schema_fixes.sql`) in order in Supabase SQL Editor.
2. **Supabase Tier:** Upgrade project to **Supabase Pro** before opening to 300 alumni (enables automated daily backups + PITR, 500 concurrent Realtime connections, 100 GB storage, and prevents 7-day inactivity pausing).
3. **Replace Placeholder Content:** Log in as Super Admin → `/admin/content` and update Official Association Bank Name, Account Name, Account Number, Secretariat Phone, and Email (replacing seed placeholders `2014000000` / `+234 800 000 2014`).
4. **Record Opening Balance:** Go to `/admin/expenses` → **Set Opening Balance** to record the verified pre-platform treasury balance.
5. **Provision ≥ 2 Super Admins:** Promote at least two Exco leaders to `super_admin` to eliminate single-person dependency.
6. **Verify Email & Push Env Vars in Vercel:**
   - Set all required keys listed in `README.md` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, VAPID keys, `RESEND_API_KEY`, `EMAIL_FROM`, `SECURITY_ALERT_EMAIL`, and optional `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
   - Verify Resend sending domain (SPF, DKIM, DMARC) so invitations and security alerts do not hit spam.

---

## 2. Admin & Treasurer Standard Operating Procedure (SOP)
- **Payment Verification SLA (`/admin/payments`):** Review pending member receipts within 48 hours. Self-approval is blocked at the database level (`approve_payment_submission` RPC).
- **Monthly Reconciliation (`/admin/expenses` → Financial Reports):** At month-end, export both the 2-sheet Excel (`.xlsx`) and PDF Contribution Report and archive to the Exco Google Drive.
- **Member Lifecycle (`/admin/members`):**
  - Prefer **Suspend** over **Delete** for temporary disputes.
  - **Delete** (Super Admin only) anonymizes PII while preserving all approved financial records and audit trails.

---

## 3. Member Quick-Start Guide (Web & Android PWA)
1. **Install as App (Android Chrome):** Visit the portal URL → tap **"Install"** on the bottom banner (or Chrome menu → *Add to Home screen*).
2. **Enable Push Notifications:** Open the installed app → tap **Enable Notifications** in the top banner to receive instant alerts for announcements, community chat, and private messages.
3. **Pay Monthly Dues (₦1,000/mo from July 2026):** Go to **My Contributions**, copy the Official Association Account Number, transfer your dues, and click **Submit Payment**. Phone screenshots are automatically compressed under 300 KB before upload.
4. **Offline Mode:** If your internet drops, a red **"No network connection — Retrying..."** banner appears and automatically switches to green **"Network restored"** once your connection returns.

---

## 4. Backup, Restore & Security Alert Triage
- **Database Backups:** Verify daily Supabase Pro automated backups monthly; perform a test restore to a staging branch quarterly.
- **Health Check:** Monitor `GET /api/health?deep=1` (returns `200 { ok: true, db: "ok" }` or `503` if degraded).
- **Security Alerts:** All rate-limit and suspicious auth events are logged to `audit_logs`, displayed in the Super Admin notification bell, and emailed (throttled) to `SECURITY_ALERT_EMAIL`.
