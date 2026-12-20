# API Documentation & Postman Testing Guide — PSSMx Expols

**Version:** 1.1  
**Last Updated:** December 19, 2026  
**Local Base URL:** `http://localhost:3000`  
**Production Base URL:** `https://expols.com.ng`

---

## 1. Quick Start for Anyone Using Postman (Read This First)

This guide documents **all 17 backend API routes** in the PSSMx Expols platform. Even if you are new to Postman, follow these 3 steps to start testing in under 2 minutes:

### Step A — Create a Postman Environment
1. Open **Postman** → click **Environments** (left sidebar) → **+** (Create Environment) → name it `PSSMx Local`.
2. Add these variables:

| Variable | Initial / Current Value | Purpose |
| :--- | :--- | :--- |
| `base_url` | `http://localhost:3000` | Server address (switch to Vercel URL for production) |
| `session_cookie` | *(paste from Step B below)* | Authenticated Supabase browser cookie |
| `group_id` | *(UUID of a chat channel or DM)* | Used when testing Chat & Push endpoints |
| `message_id` | *(UUID returned by Send Message)* | Used when testing Delete Message |
| `target_profile_id` | *(UUID of another active member)* | Used when testing Direct Messages & Member Actions |

3. Select **`PSSMx Local`** in the top-right environment dropdown in Postman.

### Step B — How Authentication Works in Postman
PSSMx Expols uses **Supabase HTTP-Only Session Cookies** (`@supabase/ssr`), not static API keys.
- **Public endpoints** (like `/api/health`, `/api/auth/signup`, `/api/auth/validate-invitation`) need **no cookie**.
- **Authenticated endpoints** (`/api/chat/*`, `/api/push/*`, `/api/admin/*`, `/api/auth/register-profile`) require a valid logged-in session cookie:
  1. Open `http://localhost:3000/login` in Chrome and log in (use a `member` account to test member routes, or a `super_admin` account to test admin routes).
  2. Press **`F12`** (DevTools) → **Network** tab → refresh the page → click any request to `localhost:3000`.
  3. Under **Request Headers**, copy the full value of the **`Cookie`** header (it contains `sb-...-auth-token=...`).
  4. Paste it into your Postman environment variable `session_cookie`.
  5. On every authenticated request in Postman, add header:
     - **Key:** `Cookie`  |  **Value:** `{{session_cookie}}`
     - **Key:** `Content-Type`  |  **Value:** `application/json` (for `POST` / `PATCH` / `DELETE` with JSON body)

### Step C — Common HTTP Status Codes You Will See
| Status | Meaning |
| :---: | :--- |
| **`200 OK`** | Request succeeded and returned data. |
| **`400 Bad Request`** | A required field is missing, malformed, or invalid. |
| **`401 Unauthorized`** | You are not logged in (missing or expired `Cookie` header). |
| **`403 Forbidden`** | You are logged in, but your role/permissions do not allow this action (e.g., regular `member` calling an `/api/admin/*` route). |
| **`404 Not Found`** | The target record (channel, message, member, or invite token) does not exist. |
| **`409 Conflict`** | Duplicate resource (e.g., email already registered). |
| **`429 Too Many Requests`** | Rate limit exceeded. Check the `Retry-After` response header (in seconds). |
| **`500` / `503`** | Unexpected server error or degraded database (`?deep=1` health check). |

---

## 2. Endpoint Quick-Reference Index

| # | Group | Method & Path | Auth / Role Required | Rate Limited |
| :-: | :--- | :--- | :--- | :---: |
| 1 | System | `GET` / `HEAD` `/api/health` | Public | No |
| 2 | Auth | `POST` `/api/auth/signup` | Public | Yes (10 / 10m) |
| 3 | Auth | `GET` `/api/auth/validate-invitation` | Public | Yes (25 / 5m) |
| 4 | Auth | `POST` `/api/auth/register-profile` | Authenticated (matching user) | Yes (10 / 1m) |
| 5 | Directory | `GET` `/api/directory` | Authenticated (Server-enforced privacy redaction) | No |
| 6 | Chat | `GET` `/api/chat/channels` | Authenticated (`admin` channels restricted to Exco) | No |
| 7 | Chat | `GET` `/api/chat/dm` | Authenticated (Active) | No |
| 8 | Chat | `POST` `/api/chat/dm` | Authenticated (Active) | No |
| 9 | Chat | `GET` `/api/chat/message` | Authenticated (Channel member) | No |
| 10 | Chat | `POST` `/api/chat/message` | Authenticated (Channel member) | No |
| 11 | Chat | `DELETE` `/api/chat/message` | Sender (or Admin in public channels) | No |
| 12 | Push | `POST` `/api/push/subscribe` | Authenticated | No |
| 13 | Push | `DELETE` `/api/push/subscribe` | Authenticated | No |
| 14 | Push | `POST` `/api/push/notify` | Authenticated (`admin` for announcements) | Yes (30 / 1m) |
| 15 | Admin | `PATCH` / `DELETE` `/api/admin/chat-channels` | `super_admin` only | No |
| 16 | Admin | `POST` `/api/admin/create-member` | `admin` / `super_admin` (`create_member`) | No |
| 17 | Admin | `GET` / `POST` / `PATCH` / `DELETE` `/api/admin/invitations` | `admin` / `super_admin` (`invite_members`) | No |
| 18 | Admin | `POST` `/api/admin/members/action` | `admin` (`suspend`/`restore`/`activate`), `super_admin` (`delete`/`bulk_delete`/`update_role`/`update_permissions`) | No |
| 19 | Admin | `POST` `/api/admin/opening-balance` | `super_admin` / authorized `finance_officer` | No |
| 20 | Admin | `POST` `/api/admin/financial-entry` | Authorized `admin` / `finance_officer` / `super_admin` | No |
| 21 | Admin | `GET` `/api/admin/financial-reports` | Authorized (`view_financial_reports`) | No |

---

## 3. Detailed Endpoint Specifications (Copy-Paste Ready for Postman)

### A. System & Health

#### 1. Check Server & Database Health
- **Method & URL:** `GET {{base_url}}/api/health` (or `HEAD {{base_url}}/api/health`, or `GET {{base_url}}/api/health?deep=1`)
- **Auth:** Public (no cookie needed)
- **What it does:** Used by the live Network Fallback banner (`HEAD`) and monitoring tools (`?deep=1` probes Supabase DB connectivity).
- **Success Response (`200 OK`):**
```json
{
  "ok": true,
  "db": "ok",
  "timestamp": 1765600000000
}
```

---

### B. Authentication & Registration

#### 2. Register New Alumni Account
- **Method & URL:** `POST {{base_url}}/api/auth/signup`
- **Auth:** Public (Rate limit: 10 requests / 10 min per IP)
- **Headers:** `Content-Type: application/json`
- **Request Body:**
```json
{
  "first_name": "Ibrahim",
  "middle_name": "Sani",
  "last_name": "Bello",
  "email": "ibrahim.bello@example.com",
  "phone_number": "+2348012345678",
  "whatsapp_number": "+2348012345678",
  "gender": "Male",
  "date_of_birth": "1997-05-14",
  "state_of_origin": "Niger",
  "lga": "Chanchaga",
  "current_state": "FCT Abuja",
  "current_location": "Gwarinpa",
  "occupation": "Software Engineer",
  "company": "Expols Tech",
  "password": "StrongPassword123!",
  "invite_token": ""
}
```
- **Expected Responses:**
  - `200 OK`: `{ "user_id": "...", "profile_id": "...", "requires_approval": false }`
  - `409 Conflict`: Email already registered.
  - `429 Too Many Requests`: Rate limit exceeded.

#### 3. Validate Member Invitation Token
- **Method & URL:** `GET {{base_url}}/api/auth/validate-invitation?token=YOUR_TOKEN_HERE`
- **Auth:** Public (Rate limit: 25 requests / 5 min per IP)
- **Expected Responses:**
  - `200 OK`: `{ "valid": true, "email": "...", "first_name": "...", "last_name": "...", "expires_at": "..." }`
  - `400 Bad Request`: Missing token (`?token=` omitted).
  - `404 Not Found`: Token invalid, already used, or expired.

#### 4. Register Profile for Authenticated Auth User
- **Method & URL:** `POST {{base_url}}/api/auth/register-profile`
- **Auth:** Required (`Cookie: {{session_cookie}}` — session `user.id` and `email` MUST match payload)
- **Request Body:**
```json
{
  "user_id": "AUTH_USER_UUID",
  "first_name": "Ibrahim",
  "last_name": "Bello",
  "email": "ibrahim.bello@example.com"
}
```
- **Expected Responses:** `200 OK` (`{ "profile_id": "...", "requires_approval": false }`), `401 Unauthorized`, `403 Forbidden` (session mismatch).

---

### C. Alumni Directory & Community Chat

#### 5. Fetch Privacy-Filtered Alumni Directory
- **Method & URL:** `GET {{base_url}}/api/directory`
- **Auth:** Required (`Cookie: {{session_cookie}}`)
- **What it does:** Returns active alumni profiles with each member's `privacy_settings` enforced on the server before serialization — hidden `email`, `phone_number`, `whatsapp_number`, `date_of_birth`, or `current_location` fields are returned as `null` for other members while always remaining visible to the member themselves.
- **Success Response (`200 OK`):** `{ "members": [ { "id": "...", "first_name": "...", "email": null, "phone_number": null, ... } ] }`

#### 6. List Accessible Community Chat Channels
- **Method & URL:** `GET {{base_url}}/api/chat/channels`
- **Auth:** Required (`Cookie: {{session_cookie}}`)
- **What it does:** Returns non-DM community chat channels; `admin` channels are automatically excluded for regular `member` accounts.
- **Success Response (`200 OK`):** `{ "channels": [ { "id": "...", "name": "2014 Set General", "group_type": "general" } ] }`

#### 7. List My Direct Message Threads
- **Method & URL:** `GET {{base_url}}/api/chat/dm`
- **Auth:** Required (`Cookie: {{session_cookie}}`)
- **Success Response (`200 OK`):**
```json
{
  "threads": [
    {
      "id": "DM_GROUP_UUID",
      "name": "Direct Message",
      "is_direct": true,
      "peer": {
        "id": "PEER_PROFILE_UUID",
        "first_name": "Amina",
        "last_name": "Yusuf",
        "avatar_url": null
      }
    }
  ]
}
```

#### 8. Start or Open a 1-to-1 Direct Message Thread
- **Method & URL:** `POST {{base_url}}/api/chat/dm`
- **Auth:** Required (`Cookie: {{session_cookie}}`)
- **Request Body:**
```json
{
  "target_profile_id": "{{target_profile_id}}"
}
```
- **Expected Responses:** `200 OK` (`{ "thread": { ... } }`), `400 Bad Request` (missing ID or messaging yourself), `404 Not Found` (inactive/deleted target).

#### 9. Fetch Messages in a Channel or DM (Latest 150)
- **Method & URL:** `GET {{base_url}}/api/chat/message?groupId={{group_id}}`
- **Auth:** Required (`Cookie: {{session_cookie}}`)
- **What it does:** Returns the latest 150 messages in chronological order along with fresh signed URLs for image/document/voice-note attachments.
- **Expected Responses:** `200 OK` (`{ "messages": [ ... ] }`), `400 Bad Request` (missing `groupId`), `403 Forbidden` (no access to private DM or admin channel), `404 Not Found`.

#### 10. Send a Message (Text, Reply, Image, Document, or Voice Note)
- **Method & URL:** `POST {{base_url}}/api/chat/message`
- **Auth:** Required (`Cookie: {{session_cookie}}`)
- **Request Body:**
```json
{
  "groupId": "{{group_id}}",
  "content": "Hello classmates from Postman!",
  "replyToId": null,
  "attachments": []
}
```
- **Success Response (`200 OK`):** `{ "id": "NEW_MESSAGE_UUID" }`

#### 11. Delete a Message (and Purge Its Storage Attachments)
- **Method & URL:** `DELETE {{base_url}}/api/chat/message?id={{message_id}}`
- **Auth:** Required (`Cookie: {{session_cookie}}` — Sender only in DMs; Sender or Admin in public channels)
- **Success Response (`200 OK`):** `{ "deleted": true }`

---

### D. Web Push Notifications (Android PWA & Web)

#### 12. Save / Update Push Subscription
- **Method & URL:** `POST {{base_url}}/api/push/subscribe`
- **Auth:** Required (`Cookie: {{session_cookie}}`)
- **Request Body:**
```json
{
  "endpoint": "https://fcm.googleapis.com/fcm/send/example-token",
  "keys": {
    "p256dh": "EXAMPLE_P256DH_KEY",
    "auth": "EXAMPLE_AUTH_KEY"
  }
}
```
- **Success Response (`200 OK`):** `{ "subscribed": true }`

#### 13. Remove Push Subscription
- **Method & URL:** `DELETE {{base_url}}/api/push/subscribe`
- **Auth:** Required (`Cookie: {{session_cookie}}`)
- **Request Body (optional `endpoint` — omit to remove all devices for current user):**
```json
{
  "endpoint": "https://fcm.googleapis.com/fcm/send/example-token"
}
```
- **Success Response (`200 OK`):** `{ "unsubscribed": true }`

#### 14. Trigger Push Notification (Chat / DM / Announcement)
- **Method & URL:** `POST {{base_url}}/api/push/notify`
- **Auth:** Required (`Cookie: {{session_cookie}}`, Rate limit: 30 / min)
  - `kind: "announcement"` requires `admin` or `super_admin`.
  - `kind: "chat"` enforces channel membership (`is_direct`) and role (`admin` channels).
- **Request Body (Chat example):**
```json
{
  "kind": "chat",
  "group_id": "{{group_id}}",
  "message": "New update in the community channel!"
}
```
- **Request Body (Announcement example — Admin/Super Admin only):**
```json
{
  "kind": "announcement",
  "title": "2026 Reunion Notice",
  "message": "Our annual reunion planning meeting holds this Saturday."
}
```
- **Success Response (`200 OK`):** `{ "ok": true, "push": { "sent": 12, "cleaned": 0 } }`

---

### E. Administrator & Finance Endpoints (`/api/admin/*`)

> **Role Requirement:** Log in as a `super_admin`, `admin`, or `finance_officer` to test these routes. Testing them with a regular `member` cookie is a great negative test — every route must return **`403 Forbidden`**.

#### 15. Edit or Delete a Community Chat Channel (`super_admin` only)
- **Edit Channel:** `PATCH {{base_url}}/api/admin/chat-channels`
```json
{
  "id": "{{group_id}}",
  "name": "Reunion Committee 2026",
  "description": "Coordination channel for the 2026 set reunion",
  "group_type": "committee"
}
```
- **Delete Channel:** `DELETE {{base_url}}/api/admin/chat-channels?id={{group_id}}`
- **Expected Responses:** `200 OK`, `400 Bad Request` (cannot edit/delete DM threads), `403 Forbidden` (non-Super Admin).

#### 16. Create a Member Account Directly (Admin)
- **Method & URL:** `POST {{base_url}}/api/admin/create-member`
- **Auth:** `super_admin` or authorized `admin` (`create_member`)
- **Request Body:**
```json
{
  "first_name": "Musa",
  "last_name": "Abdullahi",
  "email": "musa.abdullahi@example.com",
  "phone_number": "+2348099998888",
  "gender": "Male",
  "state_of_origin": "Niger",
  "lga": "Bosso",
  "current_state": "Lagos",
  "account_status": "active"
}
```
- **Success Response (`200 OK`):** Creates auth account + profile + default chat membership + emails password setup link.

#### 17. Manage Member Invitations (`GET`, `POST`, `PATCH`, `DELETE`)
- **Auth:** `super_admin` or authorized `admin` (`invite_members`).
- **List Invitations:** `GET {{base_url}}/api/admin/invitations`
- **Send New Invitation:** `POST {{base_url}}/api/admin/invitations`
```json
{
  "email": "classmate@example.com",
  "first_name": "Zainab",
  "last_name": "Usman",
  "personal_message": "Welcome back to the 2014 Set platform!"
}
```
*(Note: The API returns `invite_url`, `email_sent`, and invitation metadata — raw secret tokens are never exposed in responses.)*
- **Resend or Revoke Invitation:** `PATCH {{base_url}}/api/admin/invitations`
```json
{
  "id": "INVITATION_UUID",
  "action": "resend"
}
```
*(Valid `action` values: `"resend"` or `"revoke"`)*
- **Delete One or Multiple Invitations (`invite_members`, max 50 per batch):** `DELETE {{base_url}}/api/admin/invitations`
```json
{
  "ids": ["INVITATION_UUID_1", "INVITATION_UUID_2"]
}
```

#### 18. Manage Member Lifecycle, Roles & Permissions
- **Method & URL:** `POST {{base_url}}/api/admin/members/action`
- **Auth:** `admin` / `super_admin` for `suspend`, `restore`, and `activate`; **`super_admin` ONLY** for `delete`, `bulk_delete`, `update_role`, and `update_permissions`.
- **Suspend Request Body:**
```json
{
  "profile_id": "{{target_profile_id}}",
  "action": "suspend",
  "reason": "Temporary review pending verification"
}
```
- **Restore Request Body:**
```json
{
  "profile_id": "{{target_profile_id}}",
  "action": "restore",
  "reason": "Verification completed"
}
```
- **Activate Pending Member Body:**
```json
{
  "profile_id": "{{target_profile_id}}",
  "action": "activate",
  "reason": "Identity verified by Exco"
}
```
- **Delete Request Body (`super_admin` only — preserves financial history, redacts PII):**
```json
{
  "profile_id": "{{target_profile_id}}",
  "action": "delete",
  "reason": "Duplicate test account cleanup",
  "confirm_text": "member.email@example.com"
}
```
- **Bulk Delete Request Body (`super_admin` only — max 25 per batch, blocks self & other `super_admin` accounts):**
```json
{
  "action": "bulk_delete",
  "profile_ids": ["PROFILE_UUID_1", "PROFILE_UUID_2"],
  "reason": "Duplicate test accounts cleanup",
  "confirm_text": "DELETE"
}
```
- **Update Role (`super_admin` only):**
```json
{
  "profile_id": "{{target_profile_id}}",
  "action": "update_role",
  "role": "finance_officer"
}
```
- **Update Granular Permissions (`super_admin` only):**
```json
{
  "profile_id": "{{target_profile_id}}",
  "action": "update_permissions",
  "permissions": {
    "verify_payments": true,
    "view_financial_reports": true
  }
}
```

#### 19. Set or Correct Opening Balance
- **Method & URL:** `POST {{base_url}}/api/admin/opening-balance`
- **Auth:** `super_admin` or authorized `finance_officer` (`set_opening_balance`). Corrections to an existing balance require `super_admin` + `correction_reason`.
- **Request Body:**
```json
{
  "amount": 250000,
  "effective_date": "2026-07-01",
  "description": "Verified pre-platform bank treasury balance",
  "correction_reason": "Added verified cash-in-hand",
  "correction_mode": "add"
}
```
*(For replacement instead of adding, set `"correction_mode": "replace"`.)*

#### 20. Record Income or Expense Financial Entry
- **Method & URL:** `POST {{base_url}}/api/admin/financial-entry`
- **Auth:** Requires `add_income` (for `income`) or `add_expense` (for `expense`).
- **Request Body:**
```json
{
  "entry_type": "expense",
  "title": "Annual Reunion Hall Deposit",
  "amount": 50000,
  "category": "Events & Reunions",
  "entry_date": "2026-12-10",
  "description": "50% deposit for Minna event hall",
  "source_or_vendor": "Minna Civic Centre",
  "reference": "TRF-2026-001"
}
```
*(Set `"entry_type": "income"` for additional funds/donations.)*

#### 21. Query Date-Range Financial Reports
- **Method & URL:** `GET {{base_url}}/api/admin/financial-reports?startDate=2026-07-01&endDate=2026-12-31&search=`
  - Tip: Pass `?defaultLatest=true` with no dates to automatically load the latest month with approved contributions.
- **Auth:** Requires `view_financial_reports` permission.
- **Success Response (`200 OK`):** Returns `period_label`, `summary` (`total_members`, `total_months`, `grand_total`), `member_summary`, and `detailed_transactions`.

---

## 4. Recommended Postman Test Run Order (Smoke + Security Checklist)
1. **No-Auth Smoke Test:** Call `GET /api/health` and `GET /api/health?deep=1` → expect `200 OK`.
2. **Unauthenticated Security Guard Test:** Call `GET /api/admin/financial-reports`, `GET /api/chat/dm`, `POST /api/push/notify`, and `POST /api/auth/register-profile` **without** a `Cookie` header → expect **`401 Unauthorized`** on all four.
3. **Member Session Test:** Set `session_cookie` to a regular `member` cookie:
   - `GET /api/chat/dm` → `200 OK`
   - `POST /api/chat/message` → `200 OK` (save returned `id` as `message_id`)
   - `DELETE /api/chat/message?id={{message_id}}` → `200 OK`
   - `GET /api/admin/financial-reports` → **`403 Forbidden`** (confirms RBAC blocks regular members!)
4. **Super Admin Session Test:** Switch `session_cookie` to a `super_admin` cookie:
   - `GET /api/admin/financial-reports?defaultLatest=true` → `200 OK`
   - `GET /api/admin/invitations` → `200 OK`
   - `POST /api/push/notify` (`kind: "announcement"`) → `200 OK`
