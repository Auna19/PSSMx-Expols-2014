# Design Document — PSSMx Expols Alumni Platform

**Platform:** PSSMx Expols (Police Secondary School, Minna — 2014 Set)  
**Date:** December 2, 2026  

---

## 1. Design Philosophy & Principles
PSSMx Expols is designed as an authentic, trustworthy, and mature digital home for the 2014 graduating set of Police Secondary School, Minna. Rather than generic templates, the interface emphasizes:
- **Clarity & Hierarchy:** Clean card layouts, generous whitespace, and clear typographic contrast for financial figures, contribution statuses, and member profiles.
- **Authenticity:** Uses the official EX-POLS crest (`/images/logo-expols.png`) and genuine school/alumni photographs from `Supporting Document/` without AI-generated replacements.
- **Restraint:** Avoids excessive gradients, glassmorphism, or distracting animations in favor of subtle hover transitions and crisp borders.
- **Mobile-First Responsiveness:** Full support from `375px` mobile viewports (collapsible navigation drawer) to desktop multi-column dashboards.

---

## 2. Brand Identity & Color System
Defined in `src/app/globals.css` (`@theme`):

| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--color-navy-950` | `#081529` | Sidebar background, footer, dark modal overlays |
| `--color-navy-900` | `#0F2342` | Primary brand navy, hero background, primary buttons, headings |
| `--color-navy-800` | `#16325C` | Active navigation items, hover states |
| `--color-gold-500` | `#D49B28` | Primary accent, CTAs, admin highlights |
| `--color-gold-400` | `#E5B249` | Badges, dark-surface highlights |
| `--color-gold-100` | `#FDF6E3` | Subtle warm callouts, pinned highlights |
| `--color-surface` | `#F8FAFC` | Application background |

### Semantic Status Colors (`src/components/ui/StatusBadge.js`)
- **Cleared / Approved / Active / Completed:** Emerald (`bg-emerald-50 text-emerald-700 border-emerald-200`)
- **Pending / Partial:** Amber (`bg-amber-50 text-amber-700 border-amber-200`)
- **Rejected / Suspended / Failed:** Rose (`bg-rose-50 text-rose-700 border-rose-200`)
- **Historical Import:** Blue (`bg-blue-50 text-blue-700 border-blue-200`)
- **Platform Payment:** Indigo (`bg-indigo-50 text-indigo-700 border-indigo-200`)
- **Not Paid / Skipped:** Slate (`bg-slate-100 text-slate-600 border-slate-200`)

---

## 3. Typography
Loaded in `src/app/layout.js`:
- **Display & UI Sans:** `Plus Jakarta Sans` (weights 600, 700, 800) & `Inter` (weights 400, 500, 600, 700), falling back to `ui-sans-serif, system-ui, sans-serif`.

---

## 4. Information Architecture & Screen Inventory

### Public Experience
- **Landing Page (`/`):** Sticky navbar (`PublicNav`), Hero with school gate & passing-out parade photos, 4 real-time alumni highlight cards, About Us (Story, Mission, Vision, Core Values), Gallery Preview with category filters & fullscreen lightbox (`GallerySection`), Contact & Official Bank Account section, and `PublicFooter`.
- **Public Gallery (`/gallery`):** Full archive filtered by `School Days`, `Class Memories`, `Graduation`, `Alumni Gatherings`, `Reunions`, and `Other Memories`.

### Authentication & Onboarding
- **Login (`/login`):** Email/password authentication blocking suspended or deleted accounts.
- **Register (`/register`):** 3-section 19-field form (Personal Details, Alumni & Location Details with locked `2014` set, Account Security) + avatar upload, with optional `?invite=TOKEN` verification and locked invited email.
- **Password Recovery (`/forgot-password`, `/reset-password`).**

### Member Portal (`/dashboard/*`)
Shared `DashboardShell` (`src/components/layout/DashboardShell.js`) with left sidebar, mobile drawer, real-time notification bell, and profile pill:
- `/dashboard`: Personal KPIs (Months Cleared, Total Paid, Outstanding Months, Pending Verifications), Association Financial Position, Latest Announcements.
- `/dashboard/contributions`: Year-filtered monthly tracker + Multi-month payment modal (1, 5, 10, 12, or custom months at ₦1,000/month) + Platform vs. Historical payment history.
- `/dashboard/financials`: Transparent ledger summary, Recharts bar chart (Income vs. Expenses), Approved Income & Expense tables.
- `/dashboard/directory`: Search & state/location filters with privacy-aware profile modal.
- `/dashboard/chat`: Community Channels (with live unread count badges, editable/deletable by Super Admin), 1-to-1 Private Direct Messages, Voice Note recording & playback (`VoiceNotePlayer`), online presence counter, typing indicator, reply threading, and image/file attachments with lightbox preview.
- **PWA Experience & Network Fallback:** `manifest.webmanifest`, `public/sw.js` (with `public/offline.html` navigation fallback), `NetworkStatusBanner` (live red `"No network connection — Retrying..."` offline banner and green `"Network restored"` banner), `AppSplashScreen` breathing logo, `PwaInstallPrompt`, and `PushNotificationManager` for Android device alerts.
- **Performance & Scalability:** Public routes (`/` and `/gallery`) use 30-second ISR (`revalidate = 30`) backed by `unstable_cache` in `src/lib/site-data.js`, and Web Push delivery (`push-server.js`) batches fan-out in groups of 30 for 300+ concurrent users.
- `/dashboard/gallery`, `/dashboard/documents`, `/dashboard/announcements`, `/dashboard/events`, `/dashboard/profile`, `/dashboard/settings`.

### Administrator Portal (`/admin/*`)
Protected by `AdminGuard` (`src/app/admin/layout.js`):
- `/admin`: 9 executive KPIs + role-authorized Quick Actions + recent Audit Logs.
- `/admin/payments`: Verification queue with signed-URL receipt preview, Approve, Reject, and Request Resubmission actions.
- `/admin/expenses`: Tabbed **Expenses** & **Financial Reports** workspace with Opening Balance modal, Add Financial Entry modal (Income/Expense), date-range approved contribution reporting, and CSV/Excel (2-sheet)/PDF exports.
- `/admin/members`: Member search, **Invite Member** & **Invitations** tab, **Create Member Account**, Suspend/Restore/Super-Admin Delete flows, granular permission toggles, and per-member contribution history modal.
- `/admin/gallery` & `/admin/content`: Multi-photo album manager and live CMS editor.
