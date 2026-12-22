# IU-APMP Project Memory (`memory.md`)

> **Token-Saving AI Context Snapshot** — Read this file FIRST instead of scanning the whole repository.
> **Linked Version File:** [VERSION.md](./VERSION.md) | **File Directory Index:** [file.purpose.md](./file.purpose.md) | **Security Audit Backlog:** [Fixes_required.md](./Fixes_required.md)
> **Current Version:** `v2.4.5` | **Last Synced:** `2026-12-22`

---

## 🔄 Version ↔ Memory Sync Contract (MANDATORY)

Every change that updates [VERSION.md](./VERSION.md) **MUST** also update this file (`memory.md`) in the same commit:
1. Bump **Current Version** and **Last Synced** at the top of `memory.md`.
2. Append a concise summary row to the **Version Sync Log** at the bottom of `memory.md` (linking directly to the matching anchor in `VERSION.md`).
3. Update any affected section below (Tech Stack, Schema, APIs, Env Flags, Design System, Open Security Items, Commands).
4. If files were added, renamed, or deleted, update [file.purpose.md](./file.purpose.md) so every tracked file stays indexed.

---

## 1. Identity & Purpose

- **Project:** IU-APMP — Integral University Academic Project Management Portal (Department of Computer Application).
- **Scale:** 700+ students, 60+ faculty supervisors, 2 strictly segregated programs (`BCA`, `MCA`).
- **Core Goal:** Manage project team formation, topic proposals & approvals, sequential `PUGID26xxx` assignment, supervisor mentorship (cap: 5 teams/supervisor), milestones, evaluations, real-time WebSocket notifications, Excel bulk onboarding, A-Z ZIP backup/restore, and 8-sheet university Excel reporting.
- **Deployment Target:** Self-contained institutional/LAN server (`Node.js 20+ ESM`, `PostgreSQL 14+`, local filesystem backups in `database/backups/`).

---

## 2. Tech Stack

- **Frontend:** React 18, TypeScript, Vite 6, Tailwind CSS 3, Radix UI / shadcn/ui, `wouter`, TanStack Query v5, Framer Motion, Recharts, `react-hook-form` + `zod`, `lucide-react`, `jszip`, `xlsx` (legacy — slated for `exceljs` replacement).
- **Backend:** Express 4, Passport.js (`passport-local`), `express-session` + `connect-pg-simple`, `ws` (WebSockets on `/ws`), `helmet`, `express-rate-limit`, `multer`, `exceljs`, `archiver`, `unzipper`.
- **Database:** PostgreSQL via Drizzle ORM (`drizzle-orm`, `drizzle-kit push`; `DATABASE_URL` is single source of truth, `DB_*` fallback).

---

## 3. Core Architecture & Key Entry Points

- **Backend Entry:** `server/index.ts` → `helmet` → JSON/urlencoded parsers → API logger → `setupAuth()` (`server/auth.ts`) → `registerRoutes()` (`server/routes/index.ts`) → `runMigrations()` (`server/db.ts`) → `initializeDefaultUser()` → `setupWebSocket()` (`server/websocket.ts`) → Vite (dev) or static `dist/public` (prod) on `0.0.0.0:${PORT||3000}`.
- **Data Layer:** `server/db-storage.ts` (`DBStorage`, ~5,000 lines) encapsulates all Drizzle queries, transactions (`db.transaction`), `pg_advisory_xact_lock(26001)` for `PUGID26xxx` generation, backup/restore, and Excel reports.
- **Shared Source of Truth:** `shared/schema.ts` defines all Drizzle tables, enums (`UserRole`), Zod schemas, `normalizeGithubProfile()`, and TypeScript types.
- **Frontend Entry:** `client/src/App.tsx` wraps `ErrorBoundary` → `QueryClientProvider` → `ThemeProvider` → `AuthProvider` → `CourseFilterProvider` → `wouter` lazy routes + `ForcePasswordResetModal` + `GitHubProfileModal`.
- **Route Surface:** `server/routes/{auth,users,topics,groups,projects,notifications,stats,admin}.ts` + shared sanitizers/parsers in `server/routes/utils.ts`.
- **Search Engine:** `client/src/lib/search-index.ts` (whitespace-tokenized multi-word in-memory search used across catalogs and modals).
- **Excel Parsers:** `server/services/{onboarding-parser,supervisor-onboarding-parser,topic-onboarding-parser}.ts` (capped at 10 sheets / 10,000 rows per sheet).

---

## 4. Database Schema (Drizzle Tables in `shared/schema.ts`)

| Table | Purpose & Key Constraints |
|---|---|
| `users` | Accounts (`admin`/`coordinator`/`supervisor`/`student`), `course` (`BCA`/`MCA`), `enrollmentNumber`, `empId`, `prefix`, `designation`, `mobile`, `forcePasswordReset`, `isDeleted`, GitHub fields (`githubUsername`, `githubProfileUrl`, `githubRepoUrl`, `githubEmail`, `githubUpdatedAt`). |
| `student_groups` | Project teams with `course`, `projectTeamId` (e.g. `A-01`), `supervisorId` (nullable), `maxSize` (BCA: 5, MCA: 2), `createdById`. |
| `student_group_members` | Membership & invite state (`pending`/`accepted`/`rejected`). Partial unique index `idx_student_group_members_unique_accepted` guarantees 1 accepted team per student. |
| `project_topics` | Proposals with `course`, `topicCode` (`PUGID26xxx`), `status` (`pending`/`pending_supervisor`/`approved`/`rejected`), `submittedById`, `isDeleted`. |
| `student_projects` | Active student/team ↔ topic bindings with `progress` (`0-100`) and `status`. |
| `project_assessments` | Supervisor/Coordinator grading (`score`, `feedback`). |
| `project_milestones` | 5-phase/custom checkpoints per project. |
| `notifications` | Persistent per-user WebSocket inbox. |
| `user_notification_preferences` | Opt-in booleans (`emailNotifications`, `projectUpdates`, `deadlineReminders`, `systemAnnouncements`). |
| `session` | `connect-pg-simple` session table (15-min rolling inactivity timeout). |

---

## 5. RBAC & Core Workflows

- **Student:** Course-isolated (`BCA`/`MCA`). Views approved topics in own course, selects 1 topic (irreversible `AlertDialog` for BCA; MCA proposes topics to assigned supervisor first), views team GitHub roster & own assessments, cannot leave or edit team rosters. First login prompts `ForcePasswordResetModal` (if flagged) and `GitHubProfileModal` (if missing).
- **Supervisor:** Dedicated `/projects` ("My Topics & Teams" sorted Picked → Approved/Available → Pending), `/topics`, `/supervisor-evaluations`. Endorses/rejects MCA suggestions, grades mentored projects (`isSupervisorForProject()`). GitHub visibility scoped strictly via `getSupervisedStudentIds()`.
- **Coordinator:** Approves/rejects topics, creates direct approved topics for faculty, manages teams (`/team-management`), supervisors (`/supervisor-management`), allocations (`/manage-project`), read-only GitHub overview (`/git-repositories` for students & faculty), enrollment conflicts, and supervisor conflicts (dual-action Option 1 clone w/ new PUGID vs Option 2 migrate). Cannot modify/reset `ADMIN` or `COORDINATOR` accounts (`FORBIDDEN_TARGET_STAFF`).
- **Admin:** Full access incl. `/system-management` (A-Z `.zip` backup/export, 8-sheet `.xlsx` university report, password-confirmed streaming topological restore w/ pre-restore snapshot, password-confirmed destructive reset).

---

## 6. Design System (Material You / MD3 — v2.4.2)

- **Seed Color:** `#6750A4` (Purple/Violet) with full light (`#FFFBFE`, `#1C1B1F`, `#F3EDF7`, `#E7E0EC`, `#E8DEF8`, `#7D5260`) & derived dark (`#141218`, `#E6E0E9`, `#D0BCFF`, `#4A4458`, `#EFB8C8`, `#211F26`, `#1D1B20`) tonal palettes in `client/src/index.css` & `tailwind.config.ts` (`md-*` RGB channel vars + HSL shadcn vars).
- **Font:** Roboto (`400`, `500`, `700`). Headings default to Medium (`500`).
- **Motion:** `ease-md` (`cubic-bezier(0.2, 0, 0, 1)`), `active:scale-95`, `prefers-reduced-motion` respected.
- **Core UI Rules:**
  - Never solid white backgrounds; use tonal surfaces + organic `blur-3xl` background shapes.
  - All buttons, tabs, badges, dropdown triggers (`SelectTrigger`), text inputs (`Input`: `h-12 rounded-full`), and `<SearchBar />` (`client/src/components/ui/search-bar.tsx`) are **pill-shaped** (`rounded-full`).
  - `Textarea` uses `rounded-3xl` tonal fields. Cards use `rounded-3xl` (`bg-md-surface-container`, `shadow-sm` → `hover:shadow-md`). Dialogs/Sheets use `rounded-[28px]`.
  - Dashboard hero uses `rounded-[28px] md:rounded-[48px]` with radial aura wash.
  - System Management uses balanced 2×2 equal-height grid with `48×48` tonal icon chips. Settings uses icon tabs, grouped read-only institutional fields, show/hide password toggles, and tonal notification rows.
  - `creator-info.tsx` intentionally keeps its custom dark portfolio aesthetic.

---

## 7. Environment Variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Primary PostgreSQL connection URI (single source of truth). |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Fallback DB settings & CLI backup/restore scripts. |
| `DB_SSL`, `DB_SSL_CA` | Enable verified TLS (`rejectUnauthorized: true`) + optional CA cert. |
| `SESSION_SECRET` | Required in production (`>= 32` chars, rejects default placeholder). |
| `ALLOW_SELF_REGISTRATION` | Must equal `"true"` to open `POST /api/register` (default closed). |
| `ADMIN_INITIAL_PASSWORD` | Overrides legacy default seeded admin password on bootstrap. |
| `TRUST_PROXY` | Set `"1"` behind a trusted reverse proxy. |
| `COOKIE_SECURE` | Set `"true"` when serving over HTTPS. |
| `ENABLE_HSTS` | Set `"true"` to enable Helmet HSTS over HTTPS. |
| `PORT` | HTTP/WS port (default `3000`). |
| `ALLOWED_HOSTS` | Optional comma-separated extra hostnames allowed by Vite dev server (`vite.config.ts`). |
| `WRITE_SEED_CREDENTIALS_FILE` | Set `"true"` to opt in to writing `AccDet.txt` (`0o600`) in `scripts/seed_test_data.ts`. |
| `STUDENT_MOBILES_EXCEL` | Workbook path env var for `scripts/update_student_mobiles_from_excel.ts`. |
| `STUDENT_MOBILES_EXCEPTIONS` | Optional JSON exception-mapping file path for `scripts/update_student_mobiles_from_excel.ts`. |
| `VITE_INSTITUTION_NAME` | Optional institution subtitle displayed in sidebar. |

---

## 8. Key NPM Commands

- `npm run dev` — Start Express + Vite HMR dev server.
- `npm run build` — Build frontend (`vite build`) and bundle backend (`esbuild` → `dist/index.js`).
- `npm run start` — Start production bundle (`NODE_ENV=production node dist/index.js`).
- `npm run check` — TypeScript check (`tsc`).
- `npm run db:ensure` — Safe non-destructive schema push + admin init.
- `npm run db:setup` / `db:hard-reset` — Destructive full DB reset.
- `npm run db:backup` / `db:restore` — CLI `pg_dump` / `psql` scripts.
- `npm test` — Runs `check` + all 12 `scripts/verify_*.ts` suites.

---

## 9. Active Security Audit Summary (2026-12-21 — v2.4.4; Full Details in `Fixes_required.md`)

- **Patched in `v2.4.3`:** All **5 Critical** `npm audit` vulnerabilities fixed (`56` → `22` total; `16` prod w/ `0 critical`), `vite@6.4.6`, `express@4.22.3`, `ws@8.23.4`, `multer@2.5.0`, `drizzle-orm@0.45.4`, `start-network.sh` switched to production build, `winenv`/`AccDet.txt` untracked (`winenv` gitignored), plaintext password fallback removed from `server/auth.ts`, and `client/src/pages/track-progress.tsx` migrated from `xlsx` to `exceljs` with formula neutralization.
- **Patched in `v2.4.4` (Medium/Low Hardening Swarm):** Helmet CSP + `CORP: same-origin`, `1mb` global JSON limit (skipping `POST /api/admin/import`, route-level `25mb` after RBAC), centralized error handler, strict Zod schemas (profile, password `8..128` + client modals, notifications, topics, groups, assessment `0..100`, `https://` GitHub URLs), session regeneration + `DBStorage.revokeUserSessions()`, `isDeleted` rejection in `deserializeUser`, removed `/api/user/profile` from `forcePasswordReset` allowlist, uniform `INVALID_CREDENTIALS` login errors, fixed legacy `POST /auth/logout`, restricted Vite `allowedHosts` + removed `process.exit(1)` logger, course & GitHub PII isolation across `users`/`groups`/`stats` (+ 10s non-PII `baseStats` cache), supervisor delete & direct-topic checks, clamped pagination (`1..100`, preserving `limit=all`), sanitized route errors & reset responses, server Excel formula neutralization, `0o700`/`0o600` backup perms, `generateSqlDump` escaping & `getTableColumns()` snake_case mapping, `execFile` CLI backup/restore scripts w/ path containment, removed hardcoded PII/paths from `update_student_mobiles_from_excel.ts`, opt-in `WRITE_SEED_CREDENTIALS_FILE=true` in `seed_test_data.ts`, and `ChartStyle` CSS sanitization.
- **Remaining Highs / Operational Items (Tracked):** `xlsx@0.18.5` (server `.xls` parsers only; no npm fix), `unzipper`/`exceljs` (transitive downgrade trap), `picomatch` (`tailwindcss@3`), `zod` (`3 → 4` major migration), credential rotation / history scrub for formerly tracked `winenv` & `AccDet.txt`, plus host-level TLS proxy termination & backup encryption at rest.

---

## 10. Version Sync Log (Linked to [VERSION.md](./VERSION.md))

| Version | Date | Summary | Reference |
|---|---|---|---|
| `v2.4.5` | 2026-12-22 | Added read-only **Git Repositories** console (`/git-repositories`) & sidebar link under **Management** for Admins & Coordinators showing linked GitHub info for students and faculty, KPI coverage cards, team/topic joins, search/status/course filters, and safe CSV export. Zero DB/server changes. | [VERSION.md#version-245-current](./VERSION.md#version-245-current) |
| `v2.4.4` | 2026-12-21 | Medium & Low security hardening patch: CSP/CORP, `1mb` global JSON limit, error handler, session rotation/`revokeUserSessions`, `isDeleted` & `forcePasswordReset` guards, uniform `INVALID_CREDENTIALS`, strict Zod (`8..128` pw, `0..100` score, `https://` GitHub), course/GitHub isolation, `stats` 10s cache, Excel neutralization, `0o600` backups, `generateSqlDump` mapping, `execFile` CLI scripts, PII removal, `ChartStyle` sanitization. | [VERSION.md#version-244](./VERSION.md#version-244) |
| `v2.4.3` | 2026-12-21 | Critical & High security patch: `npm audit` `56`→`22` (`0` critical), `vite@6.4.6`, `express@4.22.3`, `ws@8.23.4`, `multer@2.5.0`, `drizzle-orm@0.45.4`, `start-network.sh` production mode, untracked `winenv`/`AccDet.txt`, removed plaintext fallback in `auth.ts`, `track-progress.tsx` migrated to `exceljs` w/ formula neutralization. | [VERSION.md#version-243](./VERSION.md#version-243) |
| `v2.4.2` | 2026-12-19 | Material You (MD3) full UI overhaul (`#6750A4`, Roboto, dark mode), pill `Input` & `<SearchBar />`, System Management 2×2 grid, Settings redesign, app-wide alignment. | [VERSION.md#version-242](./VERSION.md#version-242) |
| `v2.4.1` | 2026-12-19 | Security hardening patch: registration gate, cookie flags, `TRUST_PROXY`, `authLimiter`, `sanitizeUser`, supervisor IDOR scope, invite transactions, Coordinator escalation guard, password-confirmed imports w/ ZIP/Excel bounds, WebSocket Origin/status checks, PostgreSQL TLS. | [VERSION.md#version-241](./VERSION.md#version-241) |
| `v2.4.0` | 2026-12-18 | Student GitHub profiles + `<GitHubBadge />`, role-tailored live dashboards (`/api/stats`, scoped `/api/activities`), picked-first `/projects` ordering, scrollable user modals. | [VERSION.md#version-240](./VERSION.md#version-240) |
| `v2.3.3` | 2026-12-08 | Evaluation/topic modal alignment, `user_notification_preferences` backup parity, `SESSION_SECRET` production guard, advisory topic lock. | [VERSION.md#version-233](./VERSION.md#version-233) |
| `v2.3.2` | 2026-10-08 | Excel faculty EmpID natural sort, single-group unique index, mobile backfill, live user project status telemetry. | [VERSION.md#version-232](./VERSION.md#version-232) |
| `v2.2.0` | 2026-10-06 | IU-APMP rebrand, A-Z ZIP backup & topological restore, streaming telemetry, 8-sheet university Excel report. | [VERSION.md#version-220](./VERSION.md#version-220) |
| `v2.1.0` | 2026-10-06 | Multi-word search engine (`search-index.ts`), direct topic authoring for Admin/Coordinator. | [VERSION.md#version-210](./VERSION.md#version-210) |
