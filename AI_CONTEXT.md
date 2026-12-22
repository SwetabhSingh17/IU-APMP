# IU-APMP (Integral University Academic Project Management Portal) - AI Context

> **Start Here to Save Tokens:** Read [memory.md](./memory.md) FIRST for the compact project snapshot linked with [VERSION.md](./VERSION.md), and check [file.purpose.md](./file.purpose.md) for the complete 218-file directory index. Use this file for deep workflow context.

## Purpose
This document provides comprehensive context about the APMS project. It is intended to be read by LLMs and AI assistants to quickly understand the project's architecture, technologies, data flow, and workflows, avoiding the need to explore every file.

---

## 📋 Table of Contents

- [1. Project Overview & Core Workflows](#1-project-overview--core-workflows)
- [2. Technology Stack](#2-technology-stack)
- [3. Project Structure](#3-project-structure)
- [4. Database Schema (Drizzle ORM)](#4-database-schema-drizzle-orm)
- [5. Real-Time Notification System & Routing Logic](#5-real-time-notification-system--routing-logic)
- [6. Architectural Patterns & Guidelines](#6-architectural-patterns--guidelines)
- [7. Access Control (RBAC)](#7-access-control-rbac)

---

## 1. Project Overview & Core Workflows

APMS is a comprehensive web-based project management system for educational institutions. It streamlines project topic approval, project team formation, supervisor mentoring, and progress tracking.

### Core Workflows:

1. **Topic Proposals & Student Topic Confirmation**: 
   - **BCA**: Supervisors submit project topics. Coordinators review and approve them. Students then select from the approved pool. An `AlertDialog` confirmation modal prompts students before selection is finalized, warning that topic selection is irreversible and automatically binds their entire project team.
   - **MCA**: Coordinators assign Supervisors to Students. MCA Students propose multiple topics directly to their assigned Supervisor. Supervisors use a dedicated "Student Suggestions" tab to review, endorse, or reject topics. Once endorsed by the Supervisor and approved by the Coordinator/Admin, the project status automatically transitions to active (Auto-Project Assignment).

2. **Project Teams & Dedicated Team Management Portal (`/team-management`)**:
   - Students form groups, invite peers, and select approved topics. Strict course-based size limits are enforced: BCA teams must have 2 to 5 members, while MCA teams must have 1 to 2 members. Admins and Coordinators have exclusive authority to create single-member BCA teams and manage team members globally. Students and Supervisors do not have access to modify team rosters or leave teams; only Administrators and Coordinators can add, edit, or remove team members.
   - **Dedicated Team Management Console (`/team-management`)**: Admins and Coordinators have a centralized portal with five distinct categorization tabs:
     - `All Teams`: Complete directory of student project teams with live count badges.
     - `Pending Topics`: Teams that have not yet selected a project topic.
     - `Assigned Topics`: Teams with an active, confirmed project topic.
     - `With Supervisor`: Teams with an allotted faculty mentor.
     - `Without Supervisor`: Teams awaiting supervisor allotment (post topic selection).
   - Features real-time search across team names, descriptions, member names, enrollment numbers, supervisor names, and topic codes/titles, plus global course filtering (BCA/MCA).
   - **Administrative Operations**:
     - *Edit Team Details (`PATCH /api/student-groups/:groupId`)*: Update team name, description, and course context.
     - *Manage Members*: Add students by enrollment number or user ID (`POST /api/student-groups/:groupId/members`) with course consistency and capacity guards (BCA max 5, MCA max 2); remove individual members (`DELETE /api/student-groups/:groupId/members/:userId`) with account preservation.
     - *Safe Team Dissolution (`DELETE /api/student-groups/:groupId`)*: Dissolves the team while **preserving student accounts 100% intact** (unlinks `users.groupId`, cleans up project references, notifies members, and frees students to join or form new teams). Team deletion is also accessible via `/manage-project` cards with safety confirmation dialogs.

3. **Decoupled & Optional Supervisor Allotment**:
   - Reflecting institutional academic procedures, faculty supervisors are officially allotted to student teams when a project topic is chosen.
   - Supervisor selection during team creation (both on the student portal `/student-groups` and coordinator/admin dialogs) is optional with a default `"None (Allotted after topic selection)"` fallback.
   - Backend `POST /api/student-groups` gracefully stores `supervisorId: null` when not specified, and `PATCH /api/student-groups/:groupId/supervisor` supports assigning or unassigning supervisors (`supervisorId: null`).

4. **Supervisor Dedicated Project View ("My Topics & Teams")**: Supervisors navigating to `/projects` are given an isolated, focused portal showing only their submitted topics, live allotment status (`Picked` vs `Available`), PUGID codes, course, and allotted team rosters with enrollment numbers.

5. **Manage Project (Pending & Assigned Tabs + Real-Time Supervisor Search)**: Admins and Coordinators view all project teams categorized into "Pending" (teams without an allotted topic) and "Assigned" tabs with live count badges. The Change Supervisor dialog features a high-performance, real-time search input filtering across 60+ faculty supervisors by name, title prefix, department, designation, and email. Includes direct team deletion with safety confirmation.

6. **Course Segregation**: The system strictly segregates operations based on the Student's course (BCA or MCA). Students are isolated to their course context, while Admins, Coordinators, and Supervisors use a global UI `CourseFilterContext` toggle to switch contexts. Course filtering across users, groups, and topics employs case-insensitive matching (`UPPER(course)`) and includes member-level affiliations while preserving administrative visibility.

7. **Administration & One-Click Default Password Reset**: Admins and Coordinators manage users with full roster visibility (`limit=all`), role segmentation, and one-click default password resets (`POST /api/admin/users/:id/reset-password`). Students reset to their enrollment number, supervisors to their employee ID, with `forcePasswordReset: true` enforced on next login. Strict RBAC prevents Coordinators from resetting Admin/Coordinator accounts (`FORBIDDEN_TARGET_STAFF`), and all staff resets notify Administrators.

8. **Bulk Excel Onboarding, Real-Time Progress & First-Login Security**: Coordinators and Admins can bulk-provision cohorts from multi-sheet Excel files with live SSE progress streaming (tracking network upload, multi-sheet parsing, cryptographic account batching, and team formation). Built with an atomic progress state and native UI elements to eliminate React hook dispatcher desynchronization. The system automatically provisions accounts with initial passwords set to their identifier, forms project teams by `projectTeamId`, and sets `forcePasswordReset = true`. A non-dismissible modal and backend security interceptor enforce a mandatory password change on first login before operational APIs are accessible.

9. **Institutional Branding & Registration Gate**: Features official institutional branding (`Department_Logo.png`), standardized University typography headers, creator attributions, and a registration closed overlay on the authentication screen (`IS_REGISTRATION_OPEN = false`).

10. **Authentication Route Consolidation & Strict Scrypt Verification**: All user mutation routes (`POST`, `PATCH`, `DELETE`) are consolidated into `server/routes/admin.ts`. Since `v2.4.3`, `comparePasswords()` strictly rejects non-scrypt strings with zero plaintext fallback. Since `v2.4.4`, failed logins return uniform `401` `{ message: "Invalid username or password", code: "INVALID_CREDENTIALS" }` responses, `deserializeUser` rejects soft-deleted accounts, and password changes (`min(8).max(128)`) regenerate the session and revoke other active PostgreSQL sessions via `DBStorage.revokeUserSessions()`.

11. **Enrollment Conflict Detection & Interactive Resolution UI**: Multiple students erroneously assigned the same university enrollment number are automatically detected via `GET /api/admin/enrollment-conflicts`. Both the main Dashboard and `/user-management` display alert cards with live conflict metrics. In `/user-management`, conflicted students are visually highlighted with amber accents, given a dedicated "Conflicts" tab with inline resolution, and supported by a resolution modal (`POST /api/admin/resolve-enrollment-conflict`) that safely updates both enrollment numbers and login credentials without data loss.

12. **Project Topic Change & Notification Dispatch**: Admins and Coordinators can change or assign project topics for groups directly from `/manage-project` cards using a real-time topic picker. Updates `student_groups.projectTopicId` via `PATCH /api/student-groups/:groupId/topic` and dispatches automated notifications to all team members.

13. **Student Contact Numbers**: Student mobile phone numbers are backfilled and exposed across Admin, Coordinator, and Supervisor interfaces (team management, project tables, user management, and evaluation sheets).

14. **Tentative Supervisor Nomenclature**: Supervisor labels prior to final topic confirmation are explicitly designated as "Tentative Supervisor" on `/manage-project` to prevent student/faculty ambiguity during the team formation stage.

15. **Dedicated Supervisor Management Portal (`/supervisor-management`)**:
    - Centralized administrative console for Administrators and Coordinators to govern faculty supervisors, review topic submissions, and manage team allotments.
    - **Backend Endpoints**: `GET /api/admin/supervisors-summary` (aggregates supervisor profiles, topics, assigned teams, and mentorship metrics), `PUT /api/topics/:id` (topic status and metadata updates by admins), `DELETE /api/student-groups/:groupId/topic` (safe topic unassignment).
    - **Direct Specific Group Topic Allotment**: Displays all submitted project topics directly under each supervisor with associated student group details (team name, ID, member count, member list with enrollment numbers). Provides modal dialog to assign specific student teams directly to supervisor topics (`PATCH /api/student-groups/:groupId/topic`), along with change and unassign operations that preserve student group and account records.
    - **Fully Reactive Multi-Mode Layout**: Default responsive **Cards View** reflows smoothly on all screen widths with View, Edit, and Manage Topics actions permanently accessible in the supervisor header (no horizontal scrollbar or boundary clipping). Includes a **Table View Toggle** with pinned sticky right actions for users preferring tabular format.
    - **Workload Governance**: Tracks 5-team mentorship caps, visual capacity progress bars, student counts, and status indicators (`available`, `optimal`, `high`, `maxed`).

16. **Synchronized Project Topic & Supervisor Reflection**: Ensures project topic assignments or changes made by Administrators or Coordinators reflect immediately everywhere across Student accounts (Dashboard, Projects page, Team page) and Supervisor accounts (Evaluations, "My Topics & Teams"). Dynamic supervisor attribution prioritizes assigned team mentors over topic submitters.

17. **Full Project Technology Stack Visibility**: Topic selection cards and project detail dashboards display full technology stacks as flexible badges with word-break wrapping, eliminating single-line ellipsis truncations (`line-clamp-1`) so students can thoroughly evaluate project tech requirements before selection.

18. **Multi-Word Search Engine & In-Memory Indexing (`client/src/lib/search-index.ts`)**:
    - Resolves multi-word search query handling where words after spaces were previously ignored.
    - Tokenizes queries on whitespace into discrete lowercase terms with trailing-whitespace typing tolerance.
    - Generates multi-attribute search documents aggregating titles, codes, descriptions, technologies, member names, and supervisors.
    - Provides high-performance in-memory caching and sub-millisecond retrieval (0.21ms benchmark across 1,000 items) across 10 client pages and catalogs.
    - Matches server-side whitespace tokenization in `searchProjects` (`server/db-storage.ts`).

19. **Admin & Coordinator Direct Topic Creation with Faculty Assignment (`/approve-topics`)**:
    - Dedicated creation modal on the Approve Topics page for Administrators and Coordinators.
    - Features a faculty supervisor dropdown selector populated with registered faculty members.
    - Accepts all standard topic parameters (Title, Course, Category, Technologies, Complexity, Prerequisites, Description).
    - Directly saves the topic as already **Approved** and assigned to the selected faculty supervisor (`POST /api/topics/direct`), auto-generating sequential PUGID codes (`PUGID26xxx`) and dispatching instant notifications to the assigned faculty member.

20. **Reorganized Navigation Pane Hierarchy**:
    - Sidebar navigation header "Main Navigation" updated to "Navigation".
    - "Manage Project" updated to "Project Management" and grouped under the "Management" section alongside User Management, Team Management, and Supervisor Management.
    - "Setting" updated to "Account Setting".

21. **Dual-Action Supervisor Conflict Resolution System**:
    - **Detection**: `GET /api/admin/supervisor-conflicts` detects teams where the assigned faculty mentor (`student_groups.supervisorId`) differs from the project topic author (`project_topics.supervisorId`).
    - **Resolution**: `POST /api/admin/supervisor-conflicts/:groupId/resolve` supports two administrative resolution pathways:
      - `copy`: Clones the original project topic for the new supervisor with a generated institutional code (`PUGID26xxx`), re-allots the team to the clone (`isAssigned: true`), and frees the previous supervisor's original topic (`isAssigned: false`) for other student groups.
      - `migrate`: Transfers topic authorship (`supervisorId` on `project_topics`) directly to the new supervisor.
    - **Transaction Atomicity & Advisory Locking**: Both resolution pathways are wrapped in atomic database transactions (`db.transaction(async (tx) => { ... })`). PUGID generation is serialized using PostgreSQL transaction-level advisory locking (`SELECT pg_advisory_xact_lock(26001)`), completely preventing duplicate topic code allocation under concurrency. Roster member retrieval is queried strictly from `student_group_members` where `status = 'accepted'`, and all notification dispatches are deferred until post-commit.
    - **UI**: Interactive resolution modal (`client/src/components/admin/supervisor-conflict-modal.tsx`) and high-visibility warning banners on the Admin Dashboard and Supervisor Management page.

22. **Dynamic Supervisor Telemetry Ratio & Workload Capacity Formulation**:
    - **Metric**: Displays `Active Teams Allotted / Total Projects Submitted` (e.g., `5/6 Teams (High)`).
    - **Calculation**: Computes faculty workload relative to submitted proposals ($C$): $0 \to$ `available`, $\ge C \to$ `maxed`, $\ge \lceil C \times 0.7 \rceil \to$ `high`, else `optimal`.
    - **Cache Invalidation**: Cross-page mutations in `/team-management` and `/manage-project` automatically invalidate `/api/admin/supervisors-summary` and `/api/admin/supervisor-conflicts`.

23. **Supervisor Governance & Strict RBAC Enforcement**:
    - `/supervisor-management` and the summary aggregation endpoint `GET /api/admin/supervisors-summary` are strictly restricted to `Admin` and `Coordinator` roles to protect comprehensive faculty telemetry and student group rosters.
    - Faculty supervisors manage their submitted topics, review allotment statuses, and inspect assigned student teams through their dedicated `/projects` ("My Topics & Teams") portal.

24. **Multi-Sheet University Excel Reporting & Aligned Student Details Layout (`/api/admin/export-excel`)**:
    - Generates an official 8-sheet master Excel workbook (`.xlsx`) via `generateUniversityExcelReport()` in `server/db-storage.ts` using ExcelJS.
    - **Sheet 2: Student Details**: Formats the student directory with the exact standard 8 columns: `SNo.`, `TeamID`, `Enrollment`, `Student Name`, `Mobile No.`, `Email Id`, `Project`, and `Allotment`.
    - **Natural Team ID Sorting**: Groups students strictly by Team ID in natural alphanumeric order (`A-01` before `A-02` before `A-10`, followed by `B-01`, etc.), displaying complete student team rosters consecutively with team leaders first.
    - **Vertical Cell Merging**: Applies multi-row vertical cell merging across `TeamID` (bold, centered), `Project` (centered, text-wrapped), and `Allotment` (centered, multi-line wrapped supervisor name, designation, and contact details) for each team cohort, while maintaining sequential 1-based numbering in `SNo.`.
    - Completely read-only with non-blocking database queries and zero data mutations.

25. **Faculty Supervisors Excel Worksheet Ordering by EmpID**:
    - Sheet 3 ("Faculty Supervisors") in `generateUniversityExcelReport()` sorts faculty records in natural/alphanumeric ascending order of `EmpID` (`F00039`, `F00124`, `F00157`, etc.).
    - Preserves sequential `S.No` numbering (`1..62`), correct load metrics (`mentored/5`), approved topics count, and complete departmental contact information.
    - Verified by automated assertions in `scripts/verify_backup_and_excel_export.ts`.

26. **Single-Group Student Membership Enforcement & Conflict Prevention**:
    - Partial unique database index `idx_student_group_members_unique_accepted` on `student_group_members(user_id) WHERE status = 'accepted'` guarantees that a student can never hold multiple accepted memberships simultaneously.
    - Resolves the circular conflict loop between overlapping teams (e.g. F-04 and F-06).
    - `resolveSupervisorConflict` in `server/db-storage.ts` additionally validates against cross-team member overlap before executing topic cloning or migration.

27. **Complete Student Mobile Number Provisioning**:
    - 100% of student accounts (701/701) are provisioned with verified 10-digit mobile numbers in `users.mobile` from the official university roster (`CA321_Project Lab_Team_Formation_2026-27.xlsx`), matched by enrollment number.

28. **Live Student Project Status & Supervisor Telemetry in User Management**:
    - `getAllUsers` and `getPaginatedUsers` dynamically join accepted `student_group_members`, active `student_projects`, and allotted `project_topics`.
    - Students tab displays accurate, real-time status badges (`Active` with green badge and topic tooltip, `Completed` with blue badge, or `No Project` with gray badge).
    - Supervisors display live approved topic counts.

29. **Live Activity Feed, Transactional Integrity & Schema Parity (v2.3.3)**:
    - `GET /api/activities` queries live departmental events (`DBStorage.getRecentActivities()`) rendered directly on the Dashboard alongside `averageProgress` metrics and course-filtered `getDepartmentStats()`.
    - Topic selection (`POST /api/projects` via `selectProjectTopic()`), direct creation, approval, and bulk uploads serialize `PUGID26xxx` assignment with PostgreSQL transactions and `pg_advisory_xact_lock`, preventing concurrent allotments or soft-deleted PUGID reuse.
    - Backup export/import (`server/db-storage.ts`) covers `user_notification_preferences` alongside the 8 core tables with schema-aligned `score`/`status` mappers; supervisor assessment/progress routes enforce unified `isSupervisorForProject()` checks.

30. **Departmental Student GitHub Profiles, Role-Tailored Dashboards & Dialog Usability (v2.4.0)**:
    - **Student GitHub Profile Compliance**: Added `githubUsername`, `githubProfileUrl`, `githubRepoUrl`, `githubEmail`, and `githubUpdatedAt` to `users` (`shared/schema.ts`) with idempotent `ALTER TABLE` startup checks (`server/db.ts`). Students missing GitHub details see a post-login modal (`client/src/components/auth/github-profile-modal.tsx`) and can edit anytime in Settings (`/settings`) via `PATCH /api/user/github-profile`. Clickable `<GitHubBadge />` links render publicly across Admin, Coordinator, Student team, and Supervisor interfaces, with `DBStorage.getSupervisedStudentIds()` scoping faculty visibility strictly to mentored teams.
    - **Role-Tailored Live Dashboards & Scoped Activity Feeds**: `GET /api/stats` (`server/routes/stats.ts`) computes role-tailored metrics (`overview`, `supervisorStats`, `studentStats`), and `GET /api/activities` scopes events by role privacy/mentorship. `client/src/pages/dashboard.tsx` renders tailored views for Admin, Coordinator, Supervisor (including **My Mentored Students & Live Progress** and picked-first **My Topics Snapshot**), and Student (**My Project Team & GitHub Roster**, latest mentor feedback), linking strictly to RBAC-permitted routes.
    - **Supervisor `/projects` Sorting & Scrollable User Modals**: `filterSupervisorTopics()` sorts Picked first, Approved/Available middle, and Pending bottom; `DialogContent` (`dialog.tsx`) and Admin Add/Edit User modals (`user-management.tsx`) support full viewport scrolling (`max-h-[85dvh]` + sticky footer) on macOS/Safari.

31. **Security Hardening Patch (v2.4.1)**:
    - **Environment Security Flags**: Added server-side `ALLOW_SELF_REGISTRATION` (`POST /api/register` returns `403` unless `"true"`, forcing `UserRole.STUDENT` with strict Zod validation), `TRUST_PROXY` (`"1"` to enable `trust proxy`), `COOKIE_SECURE` (`"true"` for `Secure` cookies alongside explicit `httpOnly: true` and `sameSite: "lax"`), `ADMIN_INITIAL_PASSWORD` (override default seeded admin password), and `DB_SSL`/`DB_SSL_CA` (`rejectUnauthorized: true` PostgreSQL TLS). `getSessionSecret()` enforces `>= 32` chars and rejects placeholders in production.
    - **Sanitization & Auth Guards**: Added `stripSensitiveUserFields()` (`server/db-storage.ts`) and shared `sanitizeUser`, `sanitizePublicUser`, `sanitizeTopic`, and `sanitizeProject` helpers (`server/routes/utils.ts`) stripping `password` and internal fields across topic, project, report, profile, and group endpoints. Applied `authLimiter` to `/auth/login`, `Origin` + user-status handshake checks (`1008`) in `server/websocket.ts`, auth/student-draft checks on `GET /api/topics/:id`, supervisor IDOR scoping on `GET /api/projects` and `GET /api/reports/projects/:id`, and Coordinator escalation + field-allowlist guards on `server/routes/admin.ts`. *(Legacy plaintext fallback in `comparePasswords()` was removed in v2.4.3.)*
    - *Security Patch v2.4.3 (`2026-12-21`)*: Cleared all **5 critical** `npm audit` findings (`56`→`22` total; `0 critical`, `6 high`, `14 moderate`, `2 low`), upgraded `vite@6.4.6`, `express@4.22.3`, `ws@8.23.4`, `multer@2.5.0`, and `drizzle-orm@0.45.4`, hardened `start-network.sh` to production mode, untracked `winenv`/`AccDet.txt` (`winenv` gitignored), removed the legacy plaintext password fallback from `server/auth.ts`, and replaced `xlsx` with `exceljs` (+ formula neutralization) in `client/src/pages/track-progress.tsx`. See [Fixes_required.md](./Fixes_required.md).
    - **Import, Upload & Invite Guards**: Required admin password confirmation on `POST /api/admin/import` (and matching UI input in `system-management.tsx`), added pre-`TRUNCATE` validation for all 9 tables, enforced ZIP bounds (50 entries, 50MB uncompressed, allowlist, traversal checks) and Excel parser limits (10 sheets, 10,000 rows/sheet), made `acceptGroupInvite()` transactional with pending/membership/capacity/course checks, and restricted `rejectGroupInvite()` to delete only `status = 'pending'` rows without removing active memberships or assessments.

32. **Material You (Material Design 3) UI Overhaul (v2.4.2)**:
    - Migrated typography to **Roboto** (`400`/`500`/`700`) and replaced legacy `neu`/glass tokens with Material You seed `#6750A4` light and derived dark tonal palettes (`md-*` RGB CSS variables + shadcn HSL mappings) in `client/src/index.css` and `tailwind.config.ts`.
    - Added reusable pill-shaped `client/src/components/ui/search-bar.tsx` across all 19 search inputs (plus `command.tsx`). Standardized `input.tsx` (`rounded-full h-12`), `textarea.tsx` (`rounded-3xl`), `button.tsx` (pill variants + `fab`), `select.tsx`, `tabs.tsx`, `card.tsx`, `table.tsx`, dialogs, sheets, toasts, and form controls.
    - Overhauled `main-layout.tsx`, `header.tsx`, `sidebar.tsx`, `dashboard.tsx`, `stats-card.tsx`, `system-management.tsx` (balanced 2×2 equal-height grid), `settings.tsx` (icon tabs, grouped read-only fields, password visibility toggles, tonal notification rows), `auth-page.tsx`, and `not-found.tsx`, and normalized cards, spacing, icons, `DialogFooter` gaps, and tonal pills across 20 pages and shared modals.

33. **Medium & Low Security Hardening Patch (v2.4.4)**:
    - Enabled production-safe Helmet CSP (`ENABLE_HSTS`-gated `upgradeInsecureRequests`), `CORP: same-origin`, `1mb` global `express.json()` limit (route-level `25mb` on `POST /api/admin/import` after RBAC), centralized error handler, restricted Vite `allowedHosts` (`ALLOWED_HOSTS` env), and removed `process.exit(1)` from `customLogger.error`.
    - Hardened `server/auth.ts` (`isDeleted` rejection, `/api/user/profile` removed from `forcePasswordReset`, uniform `INVALID_CREDENTIALS` login errors, strict Zod profile & `8..128` password changes with session rotation + `DBStorage.revokeUserSessions()`) and fixed legacy `POST /auth/logout`; aligned client password bounds in `settings.tsx` and `force-password-reset-modal.tsx`.
    - Locked `GET /api/students` (and student `canViewGithub`), `GET /api/stats` (+ 10s non-PII `baseStats` cache), and `GET /api/activities` strictly to `req.user.course`; hardened `topics.ts`, `groups.ts`, `projects.ts`, `users.ts`, `admin.ts`, and `shared/schema.ts` (`score` `0..100`, `https://` GitHub URLs, deduplicated group members, course isolation, supervisor delete/direct-topic checks, clamped pagination, sanitized errors & admin reset responses).
    - Added server Excel formula neutralization across `generateExcelReport()` and `ws1`–`ws8`, `0o700`/`0o600` backup permissions, `generateSqlDump()` escaping & `getTableColumns()` snake_case mapping, `execFile` CLI backup/restore scripts with path/symlink containment, PII removal from `update_student_mobiles_from_excel.ts`, opt-in `WRITE_SEED_CREDENTIALS_FILE=true` in `seed_test_data.ts`, `https:`-only `getSafeGithubUrl()`, and `ChartStyle` CSS sanitization.

34. **Read-Only Git Repositories Console (v2.4.5)**:
    - Added `client/src/pages/git-repositories.tsx` (protected route `/git-repositories` in `client/src/App.tsx`, **Management** sidebar link in `client/src/components/layout/sidebar.tsx`, and header title mapping in `client/src/components/layout/header.tsx`) restricted to `UserRole.ADMIN` and `UserRole.COORDINATOR`.
    - Displays linked GitHub info (`@username`, profile URL, repository URL, GitHub email, link status, last updated) across **All**, **Students**, **Faculty** (supervisors & coordinators), and **Admins** tabs with KPI coverage cards, client-side team/topic & faculty assignment joins, multi-word search (`@/lib/search-index`), link status & course filters, safe HTTPS link checks (`getSafeGithubUrl()`), clipboard copy, refresh, and formula-safe client-side CSV export.
    - Strictly read-only: zero database schema changes, migrations, server edits, or write queries — consumes only existing `GET /api/users` and `GET /api/student-groups` endpoints.

---

## 2. Technology Stack

- **Frontend**: React 18, Vite, TypeScript, TailwindCSS, shadcn/ui, wouter (routing), TanStack Query, Framer Motion, Recharts.
- **Backend**: Node.js, Express.js.
- **Database**: PostgreSQL (Neon Serverless / Vercel Postgres compatible).
- **ORM & Validation**: Drizzle ORM, Zod, drizzle-zod.
- **File Parsing & Generation**: ExcelJS (multi-sheet workbook support with merged-cell safety).
- **Database Sync**: `drizzle-kit push` is used for schema synchronization (no file-based migrations).
- **Authentication**: Passport.js (Local Strategy), express-session, connect-pg-simple.
- **Security & Resilience**: Helmet (HTTP headers), express-rate-limit, React Error Boundaries, first-login security interceptor.

---

## 3. Project Structure

The repository is structured as a monorepo-style full-stack application:

```
APMS/
├── client/                     # Frontend React application
│   └── src/
│       ├── pages/              # Route-level components (team-management.tsx, manage-project.tsx, etc.)
│       ├── components/ui/      # Shadcn UI primitives, pill SearchBar (search-bar.tsx) & reusable badges
│       ├── components/admin/   # Admin modals (bulk-onboarding-modal.tsx, etc.)
│       ├── components/auth/    # Authentication & onboarding modals (force-password-reset-modal.tsx, github-profile-modal.tsx)
│       ├── components/layout/  # Application shell (sidebar, header)
│       └── lib/                # Utilities, Query client, search-index.ts, and protected route logic
├── server/                     # Backend Express API
│   ├── index.ts                # Application entry point
│   ├── auth.ts                 # Authentication, passport setup, security interceptor, rate-limiting
│   ├── routes/                 # Modular API route files (auth, users, projects, topics, groups, admin)
│   ├── services/               # Service layer (onboarding-parser.ts, etc.)
│   ├── db.ts                   # Database connection with unified config resolution
│   ├── db-storage.ts           # Database interaction layer using Drizzle ORM
│   └── websocket.ts            # Session-authenticated WebSocket server for real-time notifications
├── shared/                     # Shared code
│   └── schema.ts               # Core Drizzle tables, Zod schemas, TypeScript interfaces
└── scripts/                    # DB seeding, backup, restore, setup, and verification test suites
    ├── ensure_db.ts            # Production-safe bootstrap used by start_server.bat (npm run db:ensure)
    ├── setup_db.ts             # Full destructive reset (npm run db:hard-reset)
    ├── verify_search_indexing.ts          # Search engine tokenization & benchmark suite (npm run test:search)
    ├── verify_phase_6_enhancements.ts    # Direct topic creation & UI suite (npm run test:admin-topics)
    ├── verify_password_reset_and_login.ts # Password reset & RBAC suite (npm run test:password)
    ├── verify_priority_bug_fixes.ts       # Priority bug fixes verification suite (npm run test:fixes)
    ├── verify_team_management_and_supervisor_fix.ts # Team management suite (npm run test:teams)
    ├── verify_topic_selection_and_routing.ts        # Topic confirmation & routing suite (npm run test:selection)
    ├── verify_onboarding_and_access_control.ts      # Student bulk onboarding suite (npm run test:onboarding)
    ├── verify_supervisor_onboarding_and_rbac.ts     # Faculty onboarding suite (npm run test:supervisor)
    ├── verify_bulk_topic_onboarding.ts              # Topic bulk upload & PUGID suite (npm run test:topics)
    ├── verify_backup_and_excel_export.ts            # Backup, topological restore & university Excel export suite (npm run test:backup)
    ├── verify_supervisor_conflict_and_pugid_fix.ts  # Supervisor conflict loop, advisory PUGID locking & single-group constraint suite (npm run test:conflicts)
    ├── verify_user_project_status.ts                # Dynamic student project status badges & supervisor metrics suite (npm run test:user-status)
    ├── update_student_mobiles_from_excel.ts         # CLI/env-driven student mobile backfill (no hardcoded PII)
    └── e2e_verify.ts                                # End-to-end integration test suite (npm run test:e2e)
```

---

## 4. Database Schema (Drizzle ORM)

The application relies on several core tables defined in `shared/schema.ts`:

- **users**: Stores all accounts with role-based access (`admin`, `coordinator`, `supervisor`, `student`). Student roles have a required `course` column (`BCA` or `MCA`), `enrollmentNumber`, `forcePasswordReset` boolean flag, and GitHub profile columns (`githubUsername`, `githubProfileUrl`, `githubRepoUrl`, `githubEmail`, `githubUpdatedAt`). Soft deletes are implemented via an `is_deleted` column.
- **student_groups**: Student project groups containing `course` (`BCA` or `MCA`), `projectTeamId` (e.g., `A-01`), `supervisorId`, `maxSize`, and `createdById`.
- **student_group_members**: Manages team memberships and invitation statuses (`pending`, `accepted`, `rejected`).
- **project_topics**: Topics proposed by supervisors or created directly by admins, requiring a `course` property (`BCA` or `MCA`), sequential `topicCode` (`PUGID26xxx`), and a `status` (`pending`/`approved`/`rejected`/`pending_supervisor`).
- **student_projects**: Maps groups/students to topics with progress tracking.
- **project_assessments**: Grades and feedback provided by supervisor.
- **project_milestones**: Distinct checkpoints for student projects.
- **notifications**: In-app notifications for users.
- **user_notification_preferences**: Per-user notification opt-in flags (`emailNotifications`, `projectUpdates`, `deadlineReminders`, `systemAnnouncements`).
- **sessions**: Session storage for `express-session`.

---

## 5. Real-Time Notification System & Routing Logic

APMS includes a robust real-time notification system powered by WebSockets with a persistent per-user inbox:

- **Infrastructure**: A `WebSocketServer` runs on the same HTTP port (path `/ws`). The handshake is session-authenticated: the server un-signs the `connect.sid` cookie (timing-safe, same secret as `setupAuth`), loads the session from PostgreSQL, and derives the userId from `session.passport.user`. Unauthenticated handshakes are closed with code 1008. The system broadcasts `NOTIFICATION` events strictly to the target user's active socket connections.
- **Persistence & API**: Notifications are stored in the `notifications` table and served via `GET /api/notifications` (newest first). Supporting endpoints: `PATCH /api/notifications/:id/read` (ownership-enforced), `POST /api/notifications/read-all`, and `DELETE /api/notifications` (clear own). The header bell dropdown and the `/notifications` page consume these via TanStack Query.
- **Frontend Integration**: The `useNotifications` hook in `client/src/App.tsx` establishes the connection. When a notification is received, it triggers a UI `toast()` popup ("notification blob") and automatically invalidates the `["/api/notifications"]` TanStack Query cache to instantly refresh the bell dropdown and notifications page.
- **Advanced Routing Rules**: Only relevant stakeholders receive notifications.
  - *Supervisor Allocation*: When a Supervisor is assigned or reassigned to a Project Team, the newly assigned, previously assigned, and specific group's Students are notified.
  - *Topic Approvals & Direct Allotment*: When a Coordinator approves a topic or an Admin directly assigns a topic to faculty, the assigned Supervisor and all Admins receive notifications.
  - *Account Changes*: If a Coordinator creates or modifies an account, all Admins are instantly notified.
  - *Team Edit Notifications*: Admins, Coordinators, and the relevant Supervisor are notified whenever a team's members are modified.
  - *MCA Endorsements*: Supervisors are alerted of new student suggestions, and students are alerted of endorsement/approval decisions.

---

## 6. Architectural Patterns & Guidelines

1. **API Communication**: The frontend uses TanStack Query (`@tanstack/react-query`) for data fetching, caching, and state synchronization with the Express backend.
2. **Pagination**: APIs utilize server-side pagination, returning `PaginatedResponse` objects instead of raw arrays for tables to handle large datasets efficiently.
3. **Routing**: The application uses `wouter` for lightweight client-side routing.
4. **Styling**: Tailwind CSS is used extensively alongside Radix UI primitives encapsulated in `shadcn/ui` components.
5. **Form Handling & Validation**: `react-hook-form` is used in combination with `@hookform/resolvers/zod`. Zod schemas defined in `shared/schema.ts` act as the single source of truth for both frontend form validation and backend request validation.
6. **Database Queries**: All database interactions go through Drizzle ORM. Raw SQL is discouraged. Data access logic is encapsulated in `server/db-storage.ts`. Soft deletes are implemented via the `is_deleted` column across major tables, so queries must filter `eq(table.isDeleted, false)`.
7. **UI Design System (Material You / Material Design 3)**: The application uses a Material You tonal design system derived from seed `#6750A4` with matching light and dark palettes, Roboto typography (`400`/`500`/`700`), `cubic-bezier(0.2, 0, 0, 1)` (`ease-md`) transitions, organic `blur-3xl` background shapes, `shadow-sm` → `shadow-md` progressive elevation, and `prefers-reduced-motion` support. Key elements include:
   - *Pill Controls*: Buttons, tabs, badges, dropdown triggers, text inputs (`input.tsx`), and the reusable `<SearchBar />` (`client/src/components/ui/search-bar.tsx`) all use `rounded-full` tonal surfaces with opacity state layers and `active:scale-95` feedback.
   - *Dynamic Context Pill*: Floating pill displaying live sync/notification status (`context-pill.tsx`).
   - *Aligned Page Grids*: Equal-height card grids with `48×48` tonal icon containers on Dashboard, System Management, and Settings.
8. **Performance & Caching**: Cache headers are implemented for read-heavy API endpoints to reduce database queries.
9. **Database Configuration & Bootstrap**: `DATABASE_URL` is the single source of truth — parsed by the runtime (`server/db.ts`), `drizzle.config.ts`, and `scripts/ensure_db.ts`. The `DB_*` variables act as a fallback style. `ensure_db.ts` injects the runtime-resolved URL into drizzle-kit child processes, so schema operations can never target a different database than the running server. `npm run db:ensure` is safe to run on every start (creates missing tables + default admin, syncs schema changes, never wipes).
10. **Destructive Operations**: The hard reset (`POST /api/admin/reset`) requires the admin's password (verified via scrypt) and performs a transactional `TRUNCATE ... RESTART IDENTITY CASCADE` — sequences restart at 1 and the default admin is recreated, yielding exact `npm run db:setup` parity. Backup import re-syncs table sequences past imported `MAX(id)` values to prevent PK collisions.
11. **Documentation & Future Roadmap**: `Fixes_required.md` serves as the backlog for architectural and feature proposals (e.g., Background Jobs, Advanced Rate Limiting, OpenAPI generation, Multi-Department Support, PDF generation).

---

## 7. Access Control (RBAC)

- **Student**: Can browse and search topics specific to their course (BCA/MCA), form groups, invite members, and submit milestones. Segregated by Course. Cannot leave or modify group rosters once formed.
- **Supervisor**: Has dedicated "My Topics & Teams" view (`/projects`) showing only own proposed topics and assigned student teams with rosters. Can evaluate assigned groups, grade milestones, and manage MCA topic endorsements. Cannot modify team memberships.
- **Coordinator**: Can approve/reject topic proposals, directly author approved topics and assign to faculty, oversee all projects, view department stats, manage student project teams (modify rosters, rename teams, safe team dissolution), manage faculty supervisors via `/supervisor-management` (inspect faculty loads, assign specific groups to topics, review/approve/reject topics), and manually reassign supervisors to project teams with real-time faculty search. Can reset student and supervisor passwords to defaults, but is strictly prohibited from resetting or modifying Administrator or Coordinator accounts (`FORBIDDEN_TARGET_STAFF`).
- **Admin**: Has full system access, can perform destructive actions (DB resets), manage all users and roles, direct topic creation and faculty assignment, full team management, supervisor governance via `/supervisor-management` (edit profiles, direct group topic allotment, safe unassignment), safe dissolution, reset any user's password, and reassign supervisors.
