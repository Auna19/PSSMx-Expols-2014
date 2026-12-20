# Operations Runbook — PSSMx Expols (2014 Set)

**Version:** 1.1  
**Last Updated:** December 19, 2026  
**Live Portal:** `https://expols.com.ng` | **Android Package:** `ng.com.expols.app`

---

## 1. Pre-Launch Production Checklist (300-Member Scale)
1. **Database Migrations:** Run all 10 SQL migrations (`supabase/migrations/001` through `010_security_hardening.sql`) in order in Supabase SQL Editor.
2. **Supabase Tier:** Upgrade project to **Supabase Pro** before opening to 300 alumni (enables automated daily backups + PITR, 500 concurrent Realtime connections, 100 GB storage, and prevents 7-day inactivity pausing).
3. **Replace Placeholder Content:** Log in as Super Admin → `/admin/content` and verify Official Association Bank Name, Account Name, Account Number, Secretariat Phone, and Email (`secretariat@expols.com.ng`).
4. **Record Opening Balance:** Go to `/admin/expenses` → **Set Opening Balance** to record the verified pre-platform treasury balance.
5. **Provision ≥ 2 Super Admins:** Promote at least two Exco leaders to `super_admin` to eliminate single-person dependency.
6. **Verify Email, DNS & Push Env Vars in Vercel:**
   - Set all required keys listed in `README.md` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL=https://expols.com.ng`, VAPID keys, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `SUPABASE_CUSTOM_SMTP`, `SECURITY_ALERT_EMAIL`, and optional `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
   - Confirm Resend domain verification for `expols.com.ng` (DKIM `resend._domainkey`, SPF `rsend`/`send` CNAMEs, DMARC) and confirm branded auth email templates in `supabase/email-templates/` are synced in Supabase Auth.
7. **Verify Privacy Policy & Android Asset Links:** Confirm `https://expols.com.ng/privacy` and `https://expols.com.ng/.well-known/assetlinks.json` (UTF-8 without BOM) both return `200 OK` and pass Google's Digital Asset Links check.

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

## 4. Backup, Restore, Keystore Governance & Security Alert Triage
- **Database Backups:** Verify daily Supabase Pro automated backups monthly; perform a test restore to a staging branch quarterly.
- **Android Keystore Dual-Custody Backup Governance:**
  - The Android release keystore (`android/pssmx-expols-release.keystore`) and credentials (`android/keystore-credentials.txt`) are **never** committed to Git.
  - Maintain **dual-custody encrypted backups** across at least two Exco officers (e.g., President + General Secretary / Tech Lead) in encrypted vaults (Bitwarden/1Password/encrypted drive) AND store `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, and `ANDROID_KEY_PASSWORD` in GitHub Actions Secrets so cloud builds remain reproducible even if a laptop is lost.
  - Losing the signing keystore permanently blocks updating existing installations of `ng.com.expols.app` on APKPure or direct installs.
- **Privacy Policy Maintenance:** Review `src/app/privacy/page.js` (`https://expols.com.ng/privacy`) before any new store listing update or major data-collection change.
- **Health Check:** Monitor `GET https://expols.com.ng/api/health?deep=1` (returns `200 { ok: true, db: "ok" }` or `503` if degraded).
- **Security Alerts:** All rate-limit and suspicious auth events are logged to `audit_logs`, displayed in the Super Admin notification bell, and emailed (throttled) to `SECURITY_ALERT_EMAIL` (local loopback probes are ignored automatically).
