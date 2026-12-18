# Fixes and Improvements Required

This document outlines suggested architectural, security, and maintenance improvements for the APMS project. These fixes are intended to enhance the codebase's scalability, maintainability, and security.

---

## 📋 Table of Contents
- [🚨 Priority Bugs & Issues to be Resolved](#priority-bugs--issues-to-be-resolved)
  - [🔴 Critical Priority](#critical-priority)
  - [🟠 High Priority](#high-priority)
  - [🟡 Medium Priority](#medium-priority)
  - [⚪ Low Priority](#low-priority)
- [💡 Long-Term & Architectural Improvements](#long-term--architectural-improvements)
  - [🏰 Secure like Fort Knox](#secure-like-fort-knox)
  - [🏎️ Fast like a Bugatti (Performance & Speed)](#fast-like-a-bugatti-performance--speed)
  - [⚡ Agile like a Porsche (Developer Experience & Flexibility)](#agile-like-a-porsche-developer-experience--flexibility)
  - [📐 Futuristic like a Cybertruck (UI/UX & Innovation)](#futuristic-like-a-cybertruck-uiux--innovation)
  - [1. Authentication Modernization](#1-authentication-modernization)
  - [2. Code Quality and Testing](#2-code-quality-and-testing)
  - [3. Frontend Architecture](#3-frontend-architecture)
  - [4. Performance](#4-performance)
  - [5. DevOps & Deployment](#5-devops--deployment)
  - [6. UX & Feature Gaps](#6-ux--feature-gaps)
  - [7. System Architecture & Scalability](#7-system-architecture--scalability)
  - [8. Extended Administrative Capabilities](#8-extended-administrative-capabilities)
  - [9. Frontend Polish](#9-frontend-polish)
- [✅ Resolved Issues & Release Changelog](#resolved-issues--release-changelog)
  - [v2.4.0 - Completed & Verified](#v240---completed--verified)
  - [v2.3.3 - Completed](#v233---completed)
  - [v2.3.2 - Completed & Verified](#v232---completed--verified)
  - [v2.3.1 - Completed & Verified](#v231---completed--verified)
  - [v2.3.0 - Completed & Verified](#v230---completed--verified)
  - [v2.2.0 - Completed & Verified](#v220---completed--verified)
  - [v2.1.0 - Completed & Verified](#v210---completed--verified)
  - [v2.0.1 - Completed & Verified](#v201---completed--verified)
  - [v2.0.0 / v2 - Completed & Verified](#v200--v2---completed--verified)
  - [v1.9.7 - Completed & Verified](#v197---completed--verified)
  - [v1.9.6 - Completed & Verified](#v196---completed--verified)
  - [v1.9.5 - Completed & Verified](#v195---completed--verified)
  - [v1.9.4 - Completed & Verified](#v194---completed--verified)
  - [v1.9.3 - Completed & Verified](#v193---completed--verified)
  - [v1.9.2 - Completed & Verified](#v192---completed--verified)
  - [v1.9.1 - Completed & Verified](#v191---completed--verified)
  - [v1.9.0 - Completed & Verified](#v190---completed--verified)
  - [v1.6.0 - Completed & Security Audit](#v160---completed--security-audit)
  - [v1.4.1 Hotfixes](#v141-hotfixes)
  - [v1.4.0](#v140)
  - [v1.3.0](#v130)
  - [v1.2.0](#v120)
  - [v1.1.2](#v112)
  - [v1.0.1](#v101)

---

## 🚨 Priority Bugs & Issues to be Resolved

### 🔴 Critical Priority

- [ ] **Unauthenticated Access + Password Hash & PII Exposure on `GET /api/topics/:id`** — `server/routes/topics.ts:218-244`, `server/db-storage.ts:740-747` — **OPEN**
  - **Issue:** `GET /api/topics/:id` lacks a top-level authentication guard (`isAuthenticatedRequest` only wraps student course isolation at `server/routes/topics.ts:231`), and `DBStorage.getProjectTopic()` (`server/db-storage.ts:740-747`) attaches the full `users` row (including scrypt `password` hash, `username`, `email`, `mobile`, `empId`/`enrollmentNumber`, and `forcePasswordReset`) as `topic.submittedBy`, enabling unauthenticated hash/PII exposure and course-isolation bypass.
  - **Fix:** Require `isAuthenticatedRequest(req)` (return `401`), block students from viewing non-approved topics they did not submit, and project `submittedBy` to safe public fields (`id`, `firstName`, `lastName`, `prefix`, `department`, `designation`).

- [ ] **Client-Only Registration Gate + Mass Assignment + Role Escalation on `POST /api/register`** — `server/auth.ts:189-247`, `client/src/pages/auth-page.tsx:52,244-273`, `shared/schema.ts:79-84`, `server/db-storage.ts:103-106` — **OPEN**
  - **Issue:** `IS_REGISTRATION_OPEN = false` (`client/src/pages/auth-page.tsx:52`) is enforced only in the React UI overlay while keeping the registration form mounted in DOM (`lines 244-273`). `POST /api/register` in `setupAuth()` (`server/auth.ts:189-247`) remains open server-side, spreads unvalidated `...req.body` into `storage.createUser()` (allowing mass assignment of fields such as `id`, `groupId`, `isDeleted`, `forcePasswordReset`, `empId`, `designation` with no password validation), permits unauthenticated `supervisor` registration, and permits `coordinator` registration whenever no coordinator exists (`initializeDefaultUser()` only seeds `admin`).
  - **Fix:** Enforce a server-side registration gate (e.g., `ALLOW_SELF_REGISTRATION=true` env flag, returning `403` otherwise), validate `req.body` with a strict Zod schema picking only safe fields, force `role = UserRole.STUDENT` for self-registration, and remove registration form JSX when disabled.

---

### 🟠 High Priority

- [ ] **Plaintext Fallback in `comparePasswords()` Accepts Raw `hash.salt` Strings** — `server/auth.ts:59-87` — **OPEN**
  - **Issue:** When `stored` contains `.` (a `hash.salt` scrypt record) and scrypt comparison fails, `comparePasswords(supplied, stored)` (`server/auth.ts:59-87`) falls through to `if (stored === supplied)` (`line 79`), allowing authentication using a leaked raw `hash.salt` string, and uses non-constant-time `===`.
  - **Fix:** Only run legacy plaintext comparison (via `crypto.timingSafeEqual`) when `stored` does not match `/^[0-9a-f]{128}\.[0-9a-f]{32}$/i`, and return `false` immediately when a valid scrypt hash check fails.

- [ ] **Password Hash & Full User Record Exposure Across Topic, Project, Group & Profile Endpoints** — `server/routes/users.ts:17-28`, `server/routes/topics.ts:11-20,24-88,123-136`, `server/routes/projects.ts:10-21,49-60,79-100,196-220,223-275`, `server/routes/groups.ts:478-514`, `server/db-storage.ts:730-732,753-806,978-1048,1238-1319,2004,2092,2355-2424,3890-3979` — **OPEN**
  - **Issue:** Storage helpers (`getUserProfile`, `getTopicsForSupervisorApproval`, `getPendingTopics`, `getApprovedTopics`, `getPaginatedApprovedTopics`, `getStudentProjects`, `getAllProjects`, `getPaginatedProjects`, `updateStudentGroupTopic`, `searchProjects`) attach raw `users` rows (including `password` hashes, `username`, `forcePasswordReset`, `mobile`) to `submittedBy`, `student`, and `supervisor`, and routes return them verbatim (e.g., `GET /api/reports/projects/:id` at `server/routes/projects.ts:237` leaves `topic.submittedBy` unsanitized).
  - **Fix:** Introduce a shared `sanitizeUser` / public projection helper in `server/db-storage.ts` and strip `password` and internal auth fields before returning any topic, project, group, or profile payload.

- [ ] **IDOR / Supervisor Scope Leakage in Project & Report Endpoints** — `server/routes/projects.ts:49-60,223-275` — **OPEN**
  - **Issue:** `GET /api/projects` (`server/routes/projects.ts:49-60`) permits `SUPERVISOR` via `requireRole` and returns all paginated projects institution-wide without filtering by `req.user.id`. `GET /api/reports/projects/:id` (`server/routes/projects.ts:223-275`) permits `SUPERVISOR` without calling `storage.isSupervisorForProject(req.user.id, project)`, exposing other supervisors' students' PII, milestones, and confidential assessment scores/feedback.
  - **Fix:** Restrict `GET /api/projects` to `ADMIN`/`COORDINATOR` (or filter to supervised projects for `SUPERVISOR`), and enforce `storage.isSupervisorForProject()` on `GET /api/reports/projects/:id` for `SUPERVISOR` callers.

- [ ] **Team-Lock Bypass, Grade/Project Deletion & Arbitrary `groupId` Overwrite in Group Invite Routes** — `server/routes/groups.ts:205-232`, `server/db-storage.ts:1778-1791,1849-1879` — **OPEN**
  - **Issue:** `POST /api/groups/invite/:groupId/reject` (`server/routes/groups.ts:205-232`) calls `rejectGroupInvite` -> `removeStudentFromGroup(req.user.id, groupId)` (`server/db-storage.ts:1778-1791`) without verifying a `pending` invite row, letting already-accepted members clear `users.groupId = null` and delete their own `projectAssessments`, `projectMilestones`, and `studentProjects` (bypassing `POST /api/student-groups/:groupId/leave` at `groups.ts:303-307`). `POST /api/groups/invite/:groupId/accept` calls `acceptGroupInvite` (`db-storage.ts:1849-1879`), which unconditionally sets `users.groupId = groupId` and returns `true` even with no invite or an existing group.
  - **Fix:** In `rejectGroupInvite`, atomically delete only `status = 'pending'` rows via `.returning()`, return `false` if none existed, and never wipe active projects/assessments; in `acceptGroupInvite`, verify a `pending` invite exists inside a transaction, confirm no existing accepted group, and enforce `maxSize` and course consistency.

- [ ] **Coordinator Privilege Escalation & Mass Assignment in Admin User Routes** — `server/routes/admin.ts:353-462,465-624` — **OPEN**
  - **Issue:** `PATCH /api/admin/users/:id` (`server/routes/admin.ts:480-493`) blocks Coordinators from targeting `ADMIN` accounts or setting `role: "admin"`, but fails to block modifying `COORDINATOR` accounts or assigning `role: "coordinator"` (unlike `DELETE /api/admin/users/:id:642` and `reset-password:676`). Both `POST /api/admin/users` (`lines 355, 440`) and `PATCH /api/admin/users/:id` (`lines 471, 595`) spread unvalidated `req.body` into `createUser`/`updateUser`, enabling mass assignment of `isDeleted`, `forcePasswordReset`, `groupId`, arbitrary `role` values, and timestamps.
  - **Fix:** Enforce strict Zod schemas with explicit field allowlists on `POST`/`PATCH`, and block Coordinators from modifying `COORDINATOR` accounts or assigning the `COORDINATOR` role.

- [ ] **Unvalidated Backup Deserialization & Missing Password Confirmation on `POST /api/admin/import`** — `server/routes/admin.ts:128-197`, `server/db-storage.ts:2923-3164` — **OPEN**
  - **Issue:** Unlike `POST /api/admin/reset` (`server/routes/admin.ts:89-103`), `POST /api/admin/import` (`lines 128-197`) does not require admin password re-verification. `DBStorage.importData()` (`server/db-storage.ts:2923-3164`) truncates all live tables (`lines 2975-2980`) and inserts unvalidated entities via `.map(...)` without per-table `Array.isArray` checks or validation of `user.role`, password hash format, or `githubProfileUrl`/`githubRepoUrl`, before calling `initializeDefaultUser()` (`line 3155`).
  - **Fix:** Require admin password confirmation on `POST /api/admin/import`, enforce ZIP decompression bounds in `parseBackupPayload()`, and validate the entire parsed backup payload against strict Zod schemas (array bounds, `UserRole` enum, GitHub URL regex, scrypt hash format) before truncating any tables.

- [ ] **Unbounded Archive / Workbook Decompression & Upload Parser DoS** — `server/db-storage.ts:2858-2921`, `server/routes/admin.ts:11-14`, `server/services/onboarding-parser.ts:72-73,154`, `server/services/supervisor-onboarding-parser.ts:35,48`, `server/services/topic-onboarding-parser.ts:30,39`, `client/src/pages/system-management.tsx:101-132` — **OPEN**
  - **Issue:** `multer` (`server/routes/admin.ts:11-14`) uses 25MB `memoryStorage()` with no `fileFilter`. `DBStorage.parseBackupPayload()` (`server/db-storage.ts:2858-2921`), `system-management.tsx:101-132` (`JSZip.loadAsync`), and the Excel onboarding parsers (`ExcelJS`/`XLSX` in `onboarding-parser.ts:72-73,154`, `supervisor-onboarding-parser.ts:35,48`, `topic-onboarding-parser.ts:30,39`) decompress untrusted `.zip`/`.xlsx` files completely into memory without limits on entry count, uncompressed byte size, compression ratio, sheet count, or row bounds (`onboarding-parser.ts:154` iterates up to `worksheet.rowCount`).
  - **Fix:** Add `fileFilter` + magic-byte validation on uploads, enforce pre-decompression limits (max entries, max uncompressed size e.g. 50MB, max compression ratio e.g. 20x, streaming byte counter abort), allowlist backup ZIP entry names (`manifest.json`, `portal_full_backup.json`, `tables/*.json`), and cap sheet and row counts (e.g., max 10,000 rows).

- [ ] **Known Vulnerable Dependencies (incl. `xlsx@0.18.5` & Undeclared `axios@1.8.4`)** — `package.json:82,92,109-112,142`, `package-lock.json`, `server/services/supervisor-onboarding-parser.ts:1,35`, `server/services/topic-onboarding-parser.ts:1,30`, `client/src/pages/track-progress.tsx:16,65` — **OPEN**
  - **Issue:** `npm audit --json` reports 56 vulnerabilities (5 Critical, 29 High, 18 Moderate, 4 Low), including `vite@6.2.6` (WS arbitrary file read `GHSA-p9ff-h696-f583`, `.map` traversal, `server.fs.deny` bypasses), `proxy-addr@2.0.7` (via `express@4.21.2`), `shell-quote@1.8.2`, `xlsx@0.18.5` (Prototype Pollution `GHSA-4r6h-8v6p-xvw6` / CVE-2023-30533 & ReDoS `GHSA-5pgg-2g8v-p4x9` / CVE-2024-22363, no npm fix available), `ws@8.18.0`, `multer@2.4.0`, `zod@3.23.8`, `unzipper@0.10.14`, and an undeclared direct import of `axios@1.8.4` in `client/src/pages/track-progress.tsx:16`.
  - **Fix:** Upgrade `vite` (`>=6.4.6`), `ws` (`>=8.23.0`), `multer` (`>=2.5.0`), `express`/transitive `proxy-addr`, and `zod`; replace `xlsx` with `exceljs` across server parsers and `track-progress.tsx:65`; remove the unused `axios` import in `track-progress.tsx:16`.

- [ ] **Rate-Limit Bypass via Unthrottled `POST /auth/login` & Unconditional `trust proxy = 1`** — `server/routes/auth.ts:18-24`, `server/auth.ts:16-23,116`, `server/index.ts:113` — **OPEN**
  - **Issue:** Legacy `POST /auth/login` (`server/routes/auth.ts:18-24`) mounts `passport.authenticate("local")` without `authLimiter`. Additionally, `app.set("trust proxy", 1)` (`server/auth.ts:116`) is set unconditionally even when listening directly on `0.0.0.0:3000` (`server/index.ts:113`, `start_server.bat`, `start-network.sh`) without a reverse proxy, allowing `X-Forwarded-For` spoofing to bypass `authLimiter` on `/api/login` and `/api/register`.
  - **Fix:** Remove `/auth/login` in production or apply `authLimiter`, and enable `trust proxy` only when explicitly configured behind a reverse proxy (e.g., `TRUST_PROXY=1`).

- [ ] **Missing Session Cookie `sameSite`/`secure` Flags & No CSRF Protection** — `server/auth.ts:105-114` — **OPEN**
  - **Issue:** `sessionSettings.cookie` in `setupAuth()` (`server/auth.ts:105-114`) only sets `maxAge: 15 * 60 * 1000` (`httpOnly: true` comes from `express-session` default), leaving `sameSite` and `secure` unset, and no CSRF token or `Origin`/`Referer` validation exists on state-changing routes.
  - **Fix:** Explicitly set `httpOnly: true`, `sameSite: "lax"`, and `secure: process.env.COOKIE_SECURE === "true"` (enabled under HTTPS/reverse proxy), and add CSRF token or `Origin`/`Referer` verification on mutating endpoints.

- [ ] **Missing WebSocket `Origin` Check (CSWSH) & `forcePasswordReset`/`isDeleted` Handshake Checks** — `server/websocket.ts:63-108` — **OPEN**
  - **Issue:** `WebSocketServer({ server, path: "/ws" })` in `setupWebSocket()` (`server/websocket.ts:63-108`) performs no `Origin` check (enabling Cross-Site WebSocket Hijacking since browsers send `connect.sid` on cross-origin handshakes), and `resolveUserIdFromSession()` skips loading the user to check `user.isDeleted` and `user.forcePasswordReset`.
  - **Fix:** Validate `req.headers.origin` in `verifyClient` against allowed origins/`Host`, and query `storage.getUser(userId)` during handshake to reject `isDeleted` or `forcePasswordReset` users.

- [ ] **Committed Secrets in Tracked `winenv`, Weak `SESSION_SECRET` Validation & Hardcoded Default Admin Password** — `winenv:1-16`, `server/auth.ts:31-43`, `.env.example:33`, `start_server.bat:25-37`, `server/db-storage.ts:52-80,2842,3155`, `server/index.ts:97`, `shared/schema.ts:66` — **OPEN**
  - **Issue:** `winenv` (`winenv:1-16`) is tracked in Git with a static `SESSION_SECRET` and `DB_PASSWORD=root123`. `getSessionSecret()` (`server/auth.ts:31-43`) accepts placeholder strings copied from `.env.example:33` (`change-me-to-a-secure-random-string`) by `start_server.bat:25-37` and enforces no minimum length. `initializeDefaultUser()` (`server/db-storage.ts:52-80`, also called at `lines 2842, 3155` and `server/index.ts:97`) seeds `admin`/`Admin@123` with `forcePasswordReset` defaulting to `false` (`shared/schema.ts:66`).
  - **Fix:** Remove `winenv` from Git (`git rm --cached winenv`), add it to `.gitignore`, and rotate secrets; reject known placeholders and require `>= 32` characters in `getSessionSecret()`; source initial admin password from environment/random generation with `forcePasswordReset: true`.

- [ ] **PostgreSQL TLS Verification Disabled (`rejectUnauthorized: false`)** — `server/config/database.js:12`, `server/db.ts:76-90` — **OPEN**
  - **Issue:** `server/config/database.js:12` disables TLS certificate verification in production (`{ rejectUnauthorized: false }`), exposing remote DB traffic to MitM, and `server/db.ts:76-90` omits SSL configuration when `DB_*` environment variables are used instead of `DATABASE_URL`.
  - **Fix:** Set `rejectUnauthorized: true` (supporting `DB_SSL_CA` for custom CAs) and unify TLS configuration across `server/db.ts` and `server/config/database.js`.

---

### 🟡 Medium Priority

- [ ] **Cross-Course Student Enumeration & Student-to-Student GitHub PII Leakage on `GET /api/students`** — `server/routes/users.ts:107-157` — **OPEN**
  - **Issue:** Students calling `GET /api/students` (`server/routes/users.ts:107-157`) can omit `?course=` or query another course to enumerate all students' `enrollmentNumber`, `course`, and `groupId`. Additionally, `supervisedStudentIds` (`lines 121-123`) is `null` for `STUDENT` callers, causing `canViewGithub` (`line 137`) to evaluate `true` for all students and expose every student's `githubUsername`, `githubProfileUrl`, and `githubRepoUrl` to every other student.
  - **Fix:** Lock `course` to `req.user.course` for `STUDENT` callers and restrict `canViewGithub` so students only see GitHub details for themselves and their accepted teammates.

- [ ] **Supervisors Can Delete Approved & Allotted Topics via `DELETE /api/topics/:id`** — `server/routes/topics.ts:572-604` — **OPEN**
  - **Issue:** Despite the comment at `server/routes/topics.ts:587` ("Supervisors can only delete their own pending topics"), `lines 588-592` only check `submittedById === req.user.id` and omit `topic.status === "pending"` and `isTopicAllotted` checks, allowing supervisors to soft-delete approved and active allotted topics.
  - **Fix:** Enforce `topic.status === "pending"` and `!await storage.isTopicAllotted(topicId)` for `SUPERVISOR` deletions.

- [ ] **Team Course Isolation & Size-Constraint Bypass + Missing Validation in Group Endpoints** — `server/routes/groups.ts:9-121,124-202,478-514,537-556,626-684` — **OPEN**
  - **Issue:** In `POST /api/student-groups` (`lines 9-121`), when `req.user.course` is null/unset, `teamCourse` is falsy and `lines 73-90` skip cross-course validation and BCA/MCA size limits, while `name`/`description` lack Zod validation. `PATCH /:groupId/members` (`lines 124-202`) does not validate `enrollmentNumbers` as a deduplicated array or check `group.course`/allotted topic course. `PATCH /:groupId/topic` (`lines 478-514`) skips `topic.course === group.course`, `PATCH /:groupId` (`lines 537-556`) lacks Zod validation on `name`/`course`, and `POST /:groupId/members` (`lines 626-684`) does not validate `req.body.userId` as a positive integer.
  - **Fix:** Add Zod validation across all group routes, require a valid `BCA`/`MCA` course on team creation, deduplicate `enrollmentNumbers`, and enforce `group.course === student.course === topic.course`.

- [ ] **Missing Input Validation Across Profile, Password, Topic, Onboarding, Notifications, Assessment & Pagination Routes (+ 25MB Global JSON Limit)** — `server/index.ts:39`, `server/auth.ts:298-339,377-413`, `server/routes/admin.ts:26-27,1000`, `server/routes/projects.ts:52-53,116-120`, `server/routes/topics.ts:79-81,408-411,462-474`, `server/routes/users.ts:66-84`, `shared/schema.ts:149` — **OPEN**
  - **Issue:** `PATCH /api/user/profile` (`server/auth.ts:298-339`) lacks Zod validation; `POST /api/user/change-password` (`server/auth.ts:377-413`) only checks `newPassword.length < 6` without type or max-length bounds (which, combined with `express.json({ limit: "25mb" })` at `server/index.ts:39`, allows multi-megabyte `scrypt` CPU DoS). Unbounded `page`/`limit` (`admin.ts:26-27`, `projects.ts:52-53`, `topics.ts:79-81`), arbitrary `course` (`admin.ts:1000`), unvalidated `PUT /api/topics/:id` (`topics.ts:462-474`), missing `faculty.role === UserRole.SUPERVISOR` check (`topics.ts:408-411`), unvalidated boolean `PATCH /api/user/notifications` (`users.ts:66-84`), and unbounded assessment `score` (`projects.ts:116-120`, `shared/schema.ts:149`) also lack strict validation.
  - **Fix:** Reduce the global JSON limit (e.g., `"1mb"`, applying larger limits only to import routes), clamp `page >= 1` and `1 <= limit <= 100`, validate `course` against `["BCA", "MCA"]`, verify `faculty.role` in `/api/topics/direct`, and enforce strict Zod schemas (e.g., password `min(8).max(128)`, assessment `score` `0..100`, strict booleans) across all listed endpoints.

- [ ] **Spreadsheet Formula (CSV/Excel) Injection in Exports** — `server/db-storage.ts:3194-3239,3241-3853`, `client/src/pages/track-progress.tsx:65-69` — **OPEN**
  - **Issue:** `generateExcelReport()` (`server/db-storage.ts:3194-3239`), `generateUniversityExcelReport()` (`lines 3241-3853`), and `exportExcelMutation` (`client/src/pages/track-progress.tsx:65-69`) write user-controlled strings (`firstName`, `lastName`, `email`, `topic.title`, `topic.description`, `group.name`, `feedback`, `milestone.title`) into Excel cells without neutralizing leading formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
  - **Fix:** Neutralize any string cell value beginning with `[=+\-@\t\r]` by prefixing a single quote (`'`) or stripping unsafe leading characters before `ws.addRow` / export generation.

- [ ] **Soft-Deleted Users Retain Sessions, `forcePasswordReset` Allows `/api/user/profile` Edits & No Session Invalidation on Password Change** — `server/auth.ts:123-140,177-187,377-413`, `server/db-storage.ts:83-86` — **OPEN**
  - **Issue:** `passport.deserializeUser` (`server/auth.ts:123-140`) calls `storage.getUser(id)` (`server/db-storage.ts:83-86`) without checking `isDeleted = false`, allowing deactivated users to remain authenticated across rolling sessions. The `forcePasswordReset` middleware (`server/auth.ts:177-187`) permits `PATCH /api/user/profile` before password reset, and `POST /api/user/change-password` (`lines 377-413`) neither rotates the current session ID nor invalidates other active sessions in PostgreSQL.
  - **Fix:** Reject `user.isDeleted` in `deserializeUser`, remove `/api/user/profile` from `allowedPaths` in `forcePasswordReset`, and rotate/revoke the user's sessions upon password change.

- [ ] **CSP Disabled Globally, Permissive CORP (`cross-origin`), and Cleartext HTTP Network Binding** — `server/index.ts:32-36,113`, `start_server.bat:79-103`, `start-network.sh:40-41` — **OPEN**
  - **Issue:** `helmet({...})` (`server/index.ts:32-36`) sets `contentSecurityPolicy: false` and `crossOriginResourcePolicy: "cross-origin"`, weakening XSS defense-in-depth and cross-origin isolation. Direct `0.0.0.0` HTTP binding (`server/index.ts:113`, `start_server.bat:79-103`, `start-network.sh:40-41`) exposes credentials/cookies over cleartext LAN, and `start-network.sh` runs `NODE_ENV=development` on the network.
  - **Fix:** Enable a strict production CSP, set `crossOriginResourcePolicy: { policy: "same-origin" }`, terminate TLS at a reverse proxy with `ENABLE_HSTS=true`, and avoid running `NODE_ENV=development` on shared networks.

- [ ] **Username/Account-Status Enumeration & Raw Error/Stack-Trace Leakage** — `server/auth.ts:147-156,253-263`, `server/index.ts`, `server/routes/admin.ts:185,300,348,460,622,854,951,1028`, `server/routes/groups.ts:116,197,512,532,554,586,621,682`, `server/routes/topics.ts:373,429`, `server/routes/projects.ts:43` — **OPEN**
  - **Issue:** `LocalStrategy` / `POST /api/login` (`server/auth.ts:147-156,253-263`) expose distinct `code` values (`"USER_NOT_FOUND"` vs `"INVALID_PASSWORD"` vs `"ACCOUNT_DEACTIVATED"`) on 401 and return raw `err.message` on 500. Route catch blocks across `admin.ts`, `groups.ts`, `topics.ts`, and `projects.ts` return raw `error.message` to clients, and `server/index.ts` lacks a global Express error handler `(err, req, res, next)` (risking stack-trace leakage in `NODE_ENV=development`).
  - **Fix:** Return a uniform 401 code/message on failed logins, return generic 500 messages while logging details server-side, and mount a centralized Express error handler in `server/index.ts`.

- [ ] **Unencrypted Sensitive Backups & Snapshots Written to Disk with Default Permissions** — `server/db-storage.ts:2628-2684,2752-2806,2845-2856` — **OPEN**
  - **Issue:** `exportData()` (`lines 2628-2684`), `createFullBackupPackage()` (`lines 2752-2806`), and `createPreRestoreSnapshot()` (`lines 2845-2856`) write full database dumps (including `users` scrypt `password` hashes, `email`, `mobile`, `enrollmentNumber`) as plaintext `.zip`/`.json` files in `database/backups/` via `fs.writeFile` without encryption or `mode: 0o600`.
  - **Fix:** Write backup artifacts with restrictive permissions (`mode: 0o600`), encrypt sensitive backups at rest (or redact secrets where not required for recovery), and enforce backup retention/cleanup.

- [ ] **Shell Command Injection & Output Path Traversal in Local DB CLI Scripts** — `scripts/backup_schema.ts:12,35-55`, `scripts/restore_schema.ts:12,53-67` — **OPEN**
  - **Issue:** `createBackup` (`scripts/backup_schema.ts:12,35-55`) and `restoreDatabase` (`scripts/restore_schema.ts:12,53-67`) concatenate CLI arguments (`--output=`, positional `backupFile`) and env vars (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_NAME`) into shell command strings passed to `child_process.exec` (`execAsync`), and `backup_schema.ts` joins `--output=` into `backupsDir` without path traversal containment checks.
  - **Fix:** Replace `execAsync` shell strings with `execFile` / `spawn(..., { shell: false })` using argument arrays, and sanitize `--output` with `path.basename` / `path.resolve` containment checks inside `backupsDir`.

- [ ] **Hardcoded Real Student PII & Local Developer Path Committed in Utility Script** — `scripts/update_student_mobiles_from_excel.ts:41,82-105` — **OPEN**
  - **Issue:** Real student names, enrollment numbers (`2400101960`, `2400101894`, `2400104148`, `2400103612`), a personal mobile number (`7275121578`), and a local filesystem path (`/Users/swetabhsingh/Developer/...`) are hardcoded in `scripts/update_student_mobiles_from_excel.ts:41,82-105`.
  - **Fix:** Remove hardcoded student PII and developer paths from version control, pass the workbook path via CLI argument or environment variable, and keep exception mappings out of Git.

---

### ⚪ Low Priority

- [ ] **Default Password Echoed in Admin Reset Response & `username` Fallback** — `server/routes/admin.ts:687,696,732` — **OPEN**
  - **Issue:** Admin password reset endpoints (`server/routes/admin.ts:687,696,732`) echo the reset default password in the JSON response `message` and fall back to `username` when `enrollmentNumber`/`empId` is missing.
  - **Fix:** Omit the password value from the JSON response message and handle missing identifier fields explicitly.

- [ ] **Cross-Course Aggregate Stats & Activity Course Fallback for Students** — `server/routes/stats.ts:15-51,318` — **OPEN**
  - **Issue:** `GET /api/stats` (`server/routes/stats.ts:15-51`) allows `STUDENT` callers to pass `?course=` or omit `course` for `baseStats`, and `GET /api/activities` (`line 318`) falls back to `requestedCourse` if `req.user.course` is empty.
  - **Fix:** Lock `courseFilter` strictly to `req.user.course` for `STUDENT` callers in both endpoints.

- [ ] **`generateSqlDump` Escaping, NUL/NaN, and Drizzle CamelCase Column-Name Gaps** — `server/db-storage.ts:2686-2750` — **OPEN**
  - **Issue:** `DBStorage.generateSqlDump()` (`server/db-storage.ts:2686-2750`) only replaces `'` with `''` in `escapeSql`, omits `SET standard_conforming_strings = on;`, does not strip `\x00` or guard `NaN`/`Infinity` numbers, and outputs Drizzle camelCase keys (`Object.keys(rows[0])`) instead of PostgreSQL snake_case column names.
  - **Fix:** Emit `SET standard_conforming_strings = on;`, sanitize NUL bytes and non-finite numbers, and map Drizzle keys to SQL column names (or prefer `pg_dump` via `execFile`).

- [ ] **Vite `allowedHosts: true` & `process.exit(1)` on Logger Error** — `server/vite.ts:22-40`, `vite.config.ts:40-45`, `start-network.sh:40-41` — **OPEN**
  - **Issue:** `setupVite()` (`server/vite.ts:22-40`) and `vite.config.ts:40-45` set `allowedHosts: true`, disabling Host-header validation on the network-bound dev server (`start-network.sh:40-41`), and `customLogger.error` calls `process.exit(1)`.
  - **Fix:** Restrict `allowedHosts` to expected local/LAN hosts and remove `process.exit(1)` from `customLogger.error`.

- [ ] **Minor URL/CSS Hygiene & Dev Seed Credential File** — `shared/schema.ts:484-488`, `client/src/components/github-badge.tsx:17`, `client/src/pages/settings.tsx:551`, `client/src/components/auth/github-profile-modal.tsx:185`, `client/src/components/ui/chart.tsx:79`, `scripts/seed_test_data.ts:27,130-133` — **OPEN**
  - **Issue:** `githubProfileSchema.githubProfileUrl` (`shared/schema.ts:484-488`) is unconstrained in Zod (though `normalizeGithubProfile` filters server-side), `getSafeGithubUrl` (`github-badge.tsx:17`, `settings.tsx:551`, `github-profile-modal.tsx:185`) permits `http://` in addition to `https://`, unused `ChartStyle` (`client/src/components/ui/chart.tsx:79`) uses `dangerouslySetInnerHTML`, and `scripts/seed_test_data.ts:27,130-133` writes plaintext test credentials to `AccDet.txt`.
  - **Fix:** Enforce `https://` for GitHub URLs and add URL validation to `githubProfileSchema.githubProfileUrl`, escape CSS tokens or remove unused `ChartStyle`, and avoid writing plaintext credentials to disk in seed scripts.

---

## 💡 Long-Term & Architectural Improvements

### 🏰 Secure like Fort Knox
- **Zero Trust Architecture**: Implement strict zero-trust network boundaries, rigorous API payload validation (using Zod with strict mode), and mTLS for internal services if introduced.
- **Advanced Threat Protection**: Integrate WAF (Web Application Firewall), automated DDoS protection, and IP anomaly detection to prevent malicious traffic.
- **End-to-End Encryption (E2EE)**: Implement client-side encryption for highly sensitive fields (like personal data) before it even hits the server.
- **Biometric / WebAuthn Support**: Add Passkeys and hardware security key support (YubiKey, TouchID, FaceID) for un-phishable multi-factor authentication.

### 🏎️ Fast like a Bugatti (Performance & Speed)
- **Edge Caching & CDN**: Serve all static assets and localized frontend builds directly from edge nodes (e.g., Cloudflare/Vercel) to achieve sub-50ms latency globally.
- **Database Read Replicas & In-Memory Caching**: Configure cross-region read replicas with aggressive query caching using Redis to handle read-heavy dashboard loads instantly.
- **Wasm (WebAssembly) Processing**: Move heavy client-side computations (e.g., parsing massive Excel sheets) to WebAssembly modules for near-native execution speed.
- **Streaming SSR**: Implement server-side rendering with suspense streaming so users see critical UI immediately while data fetches in the background.

### ⚡ Agile like a Porsche (Developer Experience & Flexibility)
- **Feature Flags & Canary Deployments**: Introduce a robust feature-flagging system to instantly toggle features, enabling trunk-based development and risk-free experiments.
- **Micro-Frontends**: Decouple the React app into module-federated micro-frontends allowing independent domains (like Admin vs Student portals) to ship rapidly.
- **Fully Automated CI/CD Pipelines**: Implement multi-stage workflows with auto-provisioned preview environments for every pull request, running complete E2E test suites in parallel.
- **Event-Driven Architecture**: Refactor core state changes to use event sourcing and message queues (like RabbitMQ or Kafka), making the backend highly decoupled and extremely adaptable.

### 📐 Futuristic like a Cybertruck (UI/UX & Innovation)
- **AI-Powered Analytics (Chat with your Data)**: Integrate LLM-based chat interfaces directly into the dashboard so admins can type natural language queries (e.g., "Show me all pending MCA topics").
- [x] **Spatial / Glassmorphic UI**: Implement a cutting-edge design system utilizing glassmorphism, dynamic backdrop filters, and fluid micro-animations that feel like a modern Spatial OS.
- [x] **3D / WebGL Visualizations**: Replace standard charts with interactive, hardware-accelerated 3D data visualizations (using Three.js) for a stunning, sci-fi data experience.
- **Predictive Prefetching**: Use machine learning to predict user navigation paths and pre-load data/assets before they even click the button.
- **Voice-Driven Navigation & Commands**: Integrate Web Speech API for voice-activated navigation and hands-free dashboard control, making the UI feel like interacting with a sci-fi AI assistant.
- [x] **Dynamic Context Pill**: Implement a floating, animated status pill at the top of the UI (inspired by iOS Dynamic Island) that smoothly expands to show background tasks, active uploads, or incoming notifications (intercepting global toasts) without obscuring the main view.
- [x] **Holographic Data Grids**: Upgrade standard data tables to holographic grids with perspective tilting (using `framer-motion` 3D transforms) when hovered, giving flat data a tactile, augmented-reality feel.
- **Cursor-Tracking Spotlight**: Implement a radial gradient spotlight that follows the user's mouse cursor across the dashboard, gently illuminating the borders of cards and interactive elements as the mouse passes over them.
- [x] **Physics-Based Micro-Interactions**: Use advanced physics-based spring animations for every button press, drag-and-drop, and modal open, making the interface feel heavy, responsive, and physically grounded.
- [x] **Animated Auth Splash Screens**: Implement professional, university-grade animated splash screens for Login and Logout events, utilizing intense glassmorphism, Framer Motion, and Spatial OS aesthetics.
- **Generative UI Soundscapes**: Introduce subtle, toggleable UI sound design (using the Web Audio API) where hovering, clicking, and page transitions generate soft, futuristic sci-fi sound effects that provide auditory feedback for physical interactions.
- **Biometric Passkeys (WebAuthn)**: Enable fingerprint and Face ID login for ultra-fast, passwordless authentication using the WebAuthn API.
- **Offline-First PWA Mode**: Convert the portal into a Progressive Web App (PWA) with Service Workers to allow users to view project data offline and auto-sync when reconnected.
- **AI Form Auto-Completion**: Use an LLM to pre-fill lengthy forms (like project topic submissions) based on a single sentence description provided by the user.

### 1. Authentication Modernization
- **Password Policy Enforcement**: Add validation for minimum password length (8+ chars), complexity requirements (uppercase, number, special char), and prevent common passwords.

### 2. Code Quality and Testing
- **Automated Testing Suite**: While `package.json` includes script-based integration/verification checks (`npm test` runs `scripts/verify_*.ts`), there are still no `Vitest` unit tests or browser E2E tests (`Playwright` / `Cypress`):
  - `Vitest` for unit testing utility functions, Zod schemas, storage logic, and React hooks.
  - `Playwright` or `Cypress` for end-to-end testing of critical workflows (Topic Approval, Group Formation, Evaluation, Login).
- **Controller Separation**: Business logic currently lives inside route handler callbacks in `server/auth.ts` and `server/routes/*.ts` (already split from the legacy monolithic `server/routes.ts`). Extract shared domain logic into dedicated service/controller modules for better testability and separation of concerns.
- **Input Sanitization**: Add server-side sanitization (e.g., `xss` or `DOMPurify` on the server) for user-generated text fields (topic descriptions, feedback, group names) to prevent stored XSS attacks.

### 3. Frontend Architecture
- **React Suspense for Data**: Leverage React Suspense with TanStack Query's `useSuspenseQuery` for a more declarative loading state approach, reducing boilerplate `isLoading` checks.
- **Form Validation UX**: Ensure all forms display inline validation errors as the user types (not just on submit), using `react-hook-form`'s `mode: 'onBlur'` or `mode: 'onChange'`.

### 4. Performance
- **Image Optimization**: If profile pictures or file uploads are added in the future, implement server-side compression and responsive image serving.

### 5. DevOps & Deployment
- **Environment Variable Validation**: Use Zod to validate all required environment variables at server startup (e.g., `DATABASE_URL`, `SESSION_SECRET`), failing fast with clear error messages if any are missing.
- **Health Check Endpoint**: Add a `/api/health` endpoint that returns the server status and database connectivity, useful for load balancers and monitoring.
- **Structured Logging**: Replace `console.log` / `console.error` calls with a structured logger (e.g., `pino` or `winston`) that supports log levels, JSON output, and timestamps for production debugging.
- **Docker Support**: Add a `Dockerfile` and `docker-compose.yml` for containerized development and deployment with PostgreSQL.

### 6. UX & Feature Gaps
- **Email Notifications**: Integrate an email service (e.g., `nodemailer` + SMTP or a transactional email API) for critical events like group invitations and topic approval/rejection.
- **File Uploads**: Allow students to upload project reports/documents attached to milestones.
- **Audit Log**: Maintain a system-wide audit trail recording who performed what action and when, especially for admin operations like database resets and user deletions.

### 7. System Architecture & Scalability
- **Background Jobs System**: Integrate a message queue (e.g., `BullMQ` or `pg-boss`) for offloading long-running tasks like batch email notifications, generating heavy Excel/PDF reports, or processing periodic project progress summaries.
- **Advanced Rate Limiting**: Extend the current rate limiting beyond just authentication. Implement distinct limits for expensive endpoints (e.g., large data exports) and write-heavy endpoints (e.g., topic submissions) to prevent system abuse.
- **API Documentation**: Auto-generate OpenAPI/Swagger documentation directly from Zod schemas (using `zod-openapi` and `swagger-ui-express`) to create a live API testing interface for developers.

### 8. Extended Administrative Capabilities
- **Multi-Department Support**: Lay the groundwork for multi-tenant behavior so a single APMS instance can manage completely isolated data for multiple departments (e.g., CS, IT, Mechanical) under different Department Heads.
- **Granular RBAC System**: Migrate from simple role arrays (e.g., `requireRole([Admin, Coordinator])`) to a more granular, attribute-based access control system (like `CASL`) where permissions can be dynamically defined at the database level.

### 9. Frontend Polish
- **Mobile Responsiveness Audit**: Conduct a comprehensive pass on complex data grids (Project Table, User Management) and multi-step dialogs to ensure they are fully usable on smaller mobile viewports.
- **PDF Export Capabilities**: Supplement the existing Excel exports with client-side or server-side PDF generation (e.g., `react-pdf` or `Puppeteer`) for official, print-ready reports.

---

## ✅ Resolved Issues & Release Changelog

### v2.4.0 - Completed & Verified

- [x] **Departmental Student GitHub Profile Collection & Scoped Clickable Display** — **COMPLETED**
  - **Affected Files:** `shared/schema.ts`, `server/db.ts`, `server/db-storage.ts`, `server/auth.ts`, `server/routes/{users,groups,admin}.ts`, `client/src/components/github-badge.tsx`, `client/src/components/auth/github-profile-modal.tsx`, `client/src/App.tsx`, `client/src/pages/{settings,user-management,team-management,manage-project,supervisor-management,track-progress,supervisor-evaluations,student-groups,projects,dashboard}.tsx`, `client/src/components/{projects/project-table,student-select}.tsx`
  - **Resolution:** Added student GitHub columns (`github_username`, `github_profile_url`, `github_repo_url`, `github_email`, `github_updated_at`) with idempotent migrations, Zod normalization, mandatory login onboarding prompt for accounts lacking GitHub info, Settings editor (`PATCH /api/user/github-profile`), clickable `<GitHubBadge />` links across all Admin/Coordinator/Student/Supervisor interfaces, and `getSupervisedStudentIds()` scoping so faculty supervisors only inspect student GitHub profiles within their assigned groups/topics.

- [x] **Role-Tailored Live Dashboard Widgets & Privacy-Scoped Activity Feeds** — **COMPLETED**
  - **Affected Files:** `client/src/pages/dashboard.tsx`, `server/routes/stats.ts`, `server/db-storage.ts`
  - **Resolution:** Expanded `GET /api/stats` and `GET /api/activities` (`DBStorage.getRecentActivities`) to deliver live, role-tailored metrics and scoped event feeds across **Admin** (student cohorts, faculty bank, active projects, GitHub compliance), **Coordinator** (approvals queue, team allocations, evaluation coverage, cohort health), **Supervisor** (mentored students progress/evaluation table with clickable GitHub links, topic portfolio, picked-first snapshot, mentee-scoped activity), and **Student** (project progress, latest score/feedback, team GitHub roster, privacy-scoped course/own assessment activity), ensuring all card links stay strictly within each role's allowed routes.

- [x] **Supervisor `/projects` Picked-First Sorting & macOS/Safari Scrollable User Modals** — **COMPLETED**
  - **Affected Files:** `client/src/pages/projects.tsx`, `client/src/components/ui/dialog.tsx`, `client/src/pages/user-management.tsx`
  - **Resolution:** Updated `filterSupervisorTopics()` to order **Picked** topics first, **Approved / Available** in the middle, and **Pending** at the bottom with accurate badges. Added viewport height + smooth vertical scroll containment on `DialogContent` (`max-h-[90dvh] overflow-y-auto overscroll-contain`) and converted Admin **Add User** / **Edit User** dialogs (`max-h-[85dvh]` flex layout with sticky footer) so **Create User** and **Save Changes** remain accessible on macOS and Safari.

---

### v2.3.3 - Completed

- [x] **Supervisor Evaluation Endpoint, Payload, Schema & Authorization Alignment** — **COMPLETED**
  - **Affected Files:** `client/src/pages/supervisor-evaluations.tsx`, `server/routes/projects.ts`, `server/db-storage.ts`
  - **Resolution:** Switched supervisor evaluation submission from nonexistent `POST /api/projects/:id/evaluate` (`{ marks, feedback }`) to `POST /api/projects/:id/assess` (`{ score, feedback }`), enriched `DBStorage.getAllProjects()` with latest assessment `score`/`marks`/`feedback`, and enforced shared `DBStorage.isSupervisorForProject()` authorization (covering both topic submitters and reassigned group supervisors) across `assess`, `assessments`, and `progress` endpoints.

- [x] **Supervisor Profile Update Endpoint & Topic Modal Fixes** — **COMPLETED**
  - **Affected Files:** `client/src/pages/supervisor-management.tsx`, `client/src/pages/projects.tsx`, `client/src/pages/topics.tsx`, `server/routes/topics.ts`
  - **Resolution:** Fixed `updateSupervisorMutation` to target `PATCH /api/admin/users/${userId}`. Updated the `/projects` topic submission modal schema and fields to include required `course`, `projectType`, and string `estimatedComplexity` (`Easy` | `Medium` | `Hard`), wired form submissions on both `/projects` and `/topics` through `form.handleSubmit(...)`, and persisted `estimatedComplexity` in `POST /api/topics`.

- [x] **Backup Restore Schema Parity & `user_notification_preferences` Coverage** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `shared/schema.ts`
  - **Resolution:** Aligned `importData()` row mappers for `project_assessments` (`score`), `project_milestones` (`status`, non-null `description`), and `notifications` with `shared/schema.ts`, and included `user_notification_preferences` across `exportData()`, `generateSqlDump()`, `createFullBackupPackage()`, `parseBackupPayload()`, `importData()`, `syncSequences()`, and `resetDatabase()`.

- [x] **Dashboard Live Metrics, Course-Filtered Department Stats & Real Activity Feed** — **COMPLETED**
  - **Affected Files:** `client/src/pages/dashboard.tsx`, `server/routes/stats.ts`, `server/db-storage.ts`
  - **Resolution:** Fixed `stats?.avgProgress` → `stats?.averageProgress` in Dashboard KPIs, replaced hardcoded mock entries in `GET /api/activities` with database-backed `DBStorage.getRecentActivities()` events rendered in Dashboard's `Recent Activity` card, and updated `DBStorage.getDepartmentStats(course?)` to filter by course and aggregate actual user departments.

- [x] **Student Group Validation, MCA Topic Approvals, Concurrency Locking & Report Consistency** — **COMPLETED**
  - **Affected Files:** `client/src/pages/student-groups.tsx`, `client/src/pages/manage-project.tsx`, `server/routes/groups.ts`, `server/routes/topics.ts`, `server/routes/projects.ts`, `server/db-storage.ts`
  - **Resolution:** Made group-creation member validation course-aware (`BCA` 2–5 total, `MCA` 1–2 total), fixed creator enrollment double-counting, and gated `/api/student-groups` fetches on student-groups to `ADMIN`/`COORDINATOR`. Updated Change Topic modal to read `topicCode`/`projectType`. Included `mobile` in `getEnrollmentConflicts()`, serialized `createDirectProjectTopic`, `approveProjectTopic`, `bulkUploadProjectTopics`, and `selectProjectTopic` via transactions + `pg_advisory_xact_lock`, included deleted topics in `getNextTopicCode()`, auto-created team projects on MCA topic approval, and prioritized `studentGroup.supervisorId` across Excel Sheet 2/6 and project reports.

- [x] **React Hooks, Cache Invalidation, UI Polish, Security Hardening & Dead Code Cleanup** — **COMPLETED**
  - **Affected Files:** `client/src/pages/system-management.tsx`, `client/src/pages/approve-topics.tsx`, `client/src/pages/settings.tsx`, `client/src/components/manage-members-dialog.tsx`, `client/src/hooks/use-notifications.tsx`, `server/routes/{index,admin,groups,notifications,projects,topics,users,utils}.ts`, `server/auth.ts`, `server/websocket.ts`, `server/index.ts`
  - **Resolution:** Fixed early-return hook ordering in `system-management.tsx`, `colSpan` mismatches in `approve-topics.tsx`, `profileForm` reset sync in `settings.tsx`, prefix cache invalidation in `manage-members-dialog.tsx`, and WebSocket reconnect cleanup in `use-notifications.tsx`. Removed dead `httpServer` creation from `server/routes/index.ts`, added `parsePositiveIntParam()` validation on numeric path params, added Zod validation on `PUT /api/profile`, lowered `authLimiter` to 30 failed attempts per 15 min, enforced `getSessionSecret()` (no hardcoded fallback; mandatory `SESSION_SECRET` in production), bounded request body limits, and stopped full JSON response body logging.
  - **Verification:** `npm run check` (`tsc`), `npm run build` (`vite` + `esbuild`), `npm run test:search`, and ESM helper checks passed; DB-backed integration scripts (`npm run test:user-status`, `npm run test:backup`) require a running local PostgreSQL instance on port `5432`.

---

### v2.3.2 - Completed & Verified

- [x] **Faculty Supervisors Excel Worksheet Sorting by EmpID** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `scripts/verify_backup_and_excel_export.ts`
  - **Resolution:** Re-ordered the "Faculty Supervisors" sheet (Sheet 3) in `generateUniversityExcelReport()` using natural/alphanumeric ascending sort on `empId` (`F00039`, `F00124`, `F00157`, etc.). Aligned `S.No` sequential numbering (`1..62`). Added automated verification assertions in `scripts/verify_backup_and_excel_export.ts` confirming strictly sorted alphanumeric order.
- [x] **Supervisor Conflict Cross-Team Circular Loop & Dual-Membership Prevention** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `server/db.ts`, `shared/schema.ts`, `scripts/verify_supervisor_conflict_and_pugid_fix.ts`
  - **Resolution:** Resolved critical circular conflict between Team F-04 and Team F-06 caused by duplicate accepted membership of student 309 ("Aryan Singh"). Pruned duplicate membership, realigned F-04 to supervisor Usmani (727) and F-06 to supervisor Afaq (726), purged 35 phantom topics, and resynchronized topic code sequence to `PUGID26340`. Created partial unique PostgreSQL index `idx_student_group_members_unique_accepted` on `student_group_members(user_id) WHERE status = 'accepted'` preventing any student from joining multiple teams concurrently. Added cross-team student overlap validation in `resolveSupervisorConflict`.
- [x] **100% Student Mobile Numbers Population from Official Excel Roster** — **COMPLETED**
  - **Affected Files:** `scripts/update_student_mobiles_from_excel.ts`
  - **Resolution:** Ingested official departmental cohort file `CA321_Project Lab_Team_Formation_2026-27.xlsx`, extracted student contact records, and matched all 701 active students by enrollment number (`users.username` / `users.enrollmentNumber`). Cleaned and populated valid 10-digit phone numbers in `users.mobile` with zero data loss and zero impact on other records.
- [x] **Live Student Project Status & Supervisor Topics Telemetry in User Management** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `client/src/pages/user-management.tsx`, `scripts/verify_user_project_status.ts`
  - **Resolution:** Enriched `getAllUsers` and `getPaginatedUsers` in `server/db-storage.ts` to query accepted team memberships, student projects, and assigned project topics. Corrected the Students tab displaying "No Project" despite students holding active projects; now renders live color-coded status badges ('Active', 'Completed', 'No Project') with hover tooltips showing allotted topic code and title. Populated approved topic count for supervisors.

---

### v2.3.1 - Completed & Verified

- [x] **Atomic Database Transactions & Concurrency Advisory Locking for Conflict Resolution** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`
  - **Resolution:** Wrapped topic cloning, group reassignment, and student project mapping in an atomic database transaction (`db.transaction(async (tx) => { ... })`). Serialized sequential PUGID generation across concurrent conflict resolution requests using transaction-scoped PostgreSQL advisory locking (`SELECT pg_advisory_xact_lock(26001)`). Wrapped migration branch in an atomic transaction and deferred all notification dispatches until post-commit.
- [x] **Accepted Membership Roster Precision in Conflict Resolver** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`
  - **Resolution:** Replaced generic user group filtering with a direct database query on `student_group_members` filtering strictly by `status = 'accepted'` and `groupId = group.id`, harmonizing member retrieval with conflict detection logic.
- [x] **Client-Side Resolution Fallbacks & Missing Supervisor Validation** — **COMPLETED**
  - **Affected Files:** `client/src/pages/team-management.tsx`, `client/src/pages/manage-project.tsx`, `client/src/components/admin/supervisor-conflict-modal.tsx`
  - **Resolution:** Guarded conflict resolution buttons to disable/prevent execution if no supervisor is assigned or supervisor ID resolves to 0. Sanitized `newSupervisorId` (`undefined` when `<= 0`) in the modal to avoid ID mismatch with backend fallbacks.
- [x] **Supervisor Management Summary RBAC Hardening** — **COMPLETED**
  - **Affected Files:** `server/routes/admin.ts`, `client/src/pages/supervisor-management.tsx`, `client/src/App.tsx`, `client/src/components/layout/sidebar.tsx`
  - **Resolution:** Restricted `/api/admin/supervisors-summary` strictly to `UserRole.ADMIN` and `UserRole.COORDINATOR` to prevent unauthorized supervisor access to unfiltered faculty directory and team telemetry. Synchronized query `enabled` flags on `client/src/pages/supervisor-management.tsx` to execute exclusively for Administrators and Coordinators matching page route access.
- [x] **University Excel Export Layout Alignment & Natural Team ID Cohort Grouping** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `client/src/pages/system-management.tsx`, `scripts/verify_backup_and_excel_export.ts`
  - **Resolution:** Updated Sheet 2 of the official university workbook (`generateUniversityExcelReport()`) to the standardized "Student Details" worksheet. Enforced natural alphanumeric Team ID sorting (`A-01` before `A-02` before `A-10`, followed by `B-01`, etc.), displaying complete team rosters consecutively with team leaders first. Implemented vertical cell merging for team-level parameters (`TeamID`, `Project`, and `Allotment`) across all members of each cohort, matching the official administrative template. Formatted supervisor allotment details with clean multi-line wrapping and centered alignment while maintaining continuous 1-based sequential student numbering (`SNo.`). Verified with 78/78 automated test assertions with zero data mutations.

---

### v2.3.0 - Completed & Verified

- [x] **Interactive Dual-Action Supervisor Conflict Resolution Engine** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `server/routes/admin.ts`, `client/src/components/admin/supervisor-conflict-modal.tsx`, `client/src/pages/dashboard.tsx`, `client/src/pages/supervisor-management.tsx`, `client/src/pages/team-management.tsx`, `client/src/pages/manage-project.tsx`
  - **Resolution:** Resolved critical supervisor mentorship conflict bug where assigning a new supervisor to a student team without changing topic ownership caused the group to appear under both the original topic submitter and the newly assigned supervisor. Implemented automated conflict detection via `GET /api/admin/supervisor-conflicts`. Created dual-action resolution endpoint `POST /api/admin/supervisor-conflicts/:groupId/resolve` providing Option 1 (Copy / Clone Topic under a new `PUGID26xxx` code for the new supervisor and free the original topic for re-allotment) and Option 2 (Migrate Topic Ownership to the new supervisor). Integrated real-time alert banners on Dashboard and Supervisor Management alongside an interactive resolution modal.

- [x] **Dynamic Supervisor Telemetry Ratio & Workload Capacity Formulation** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `client/src/pages/supervisor-management.tsx`, `client/src/pages/team-management.tsx`, `client/src/pages/manage-project.tsx`
  - **Resolution:** Overhauled the broken "Number of Teams Allotted" metric on `/supervisor-management` to dynamically compute and display `Active Teams Allotted / Total Projects Submitted` (e.g., `5/6 Teams (High)`). Re-engineered `getSupervisorsWithSummary` to calculate capacity dynamically against submitted topic volume ($0 \to$ `Available`, $\ge C \to$ `Maximum`, $\ge \lceil C \times 0.7 \rceil \to$ `High`, else $\to$ `Optimal`). Added cross-page React Query cache invalidation for `/api/admin/supervisors-summary` on team and project updates.

- [x] **Faculty Supervisor Access to Supervisor Directory** — **COMPLETED**
  - **Affected Files:** `client/src/App.tsx`, `client/src/components/layout/sidebar.tsx`
  - **Resolution:** Granted `UserRole.SUPERVISOR` access to `/supervisor-management` as a read-only "Faculty Directory" in sidebar navigation and route protection, allowing faculty members to view departmental peers, research areas, and mentoring loads.

---

### v2.2.0 - Completed & Verified

- [x] **IU-APMP Institutional Rebranding** — **COMPLETED**
  - **Affected Files:** `client/index.html`, `client/src/components/layout/sidebar.tsx`, `client/src/pages/creator-info.tsx`, `package.json`, `start-network.sh`, `start_server.bat`
  - **Resolution:** Rebranded portal to IU-APMP across all headers, sidebar navigation, metadata, and scripts while preserving the authentication page layout intact.

- [x] **Complete A-Z Backup, Safe Topological Restore & Multi-Page University Excel Reporting** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `server/routes/admin.ts`, `client/src/pages/system-management.tsx`, `scripts/verify_backup_and_excel_export.ts`
  - **Resolution:** Implemented full system export packaging (.zip) covering all 8 tables, foreign-key ordered topological transactional restore with pre-restore safety snapshotting, sequence realignment, admin session retention, real-time SSE progress streaming with live terminal event viewer, and 8-sheet master Excel workbook generation.

---

### v2.1.0 - Completed & Verified

- [x] **Universal Multi-Word & Tokenized Search Engine (`client/src/lib/search-index.ts`)** — **COMPLETED**
  - **Affected Files:** `client/src/lib/search-index.ts`, `server/db-storage.ts`, `client/src/pages/student-topics.tsx`, `client/src/pages/projects.tsx`, `client/src/pages/approve-topics.tsx`, `client/src/pages/track-progress.tsx`, `client/src/pages/manage-project.tsx`, `client/src/pages/team-management.tsx`, `client/src/pages/supervisor-management.tsx`, `client/src/pages/user-management.tsx`, `client/src/pages/supervisor-evaluations.tsx`, `client/src/pages/notifications.tsx`, `scripts/verify_search_indexing.ts`
  - **Resolution:** Designed and implemented a dedicated multi-word search engine utility (`client/src/lib/search-index.ts`) providing tokenization, diacritic normalization, unified document creation, cross-attribute multi-token matching, and sub-millisecond in-memory search index caching (`createSearchIndex`). Eliminated previous bug where spaces broke search queries or dropped subsequent terms across 10 client pages and database query filters. Fully verified via automated test suite `scripts/verify_search_indexing.ts`.

- [x] **Admin & Coordinator Direct Topic Creation with Faculty Assignment (`/approve-topics`)** — **COMPLETED**
  - **Affected Files:** `client/src/pages/approve-topics.tsx`, `server/routes/topics.ts`, `server/db-storage.ts`, `scripts/verify_phase_6_enhancements.ts`
  - **Resolution:** Added dedicated "Add Topic" modal for Administrators and Coordinators on the Approve Topics page. Admins/Coordinators can select any registered faculty supervisor from a dropdown, configure topic parameters (Title, Description, Technology, Project Type, Course, Estimated Complexity), and submit. The backend directly generates the next sequential `PUGID26xxx` topic code, saves the topic as immediately **Approved**, links it to the selected faculty supervisor, and automatically dispatches a system notification to the assigned faculty member.

- [x] **Navigation Pane Reorganization & Label Renaming** — **COMPLETED**
  - **Affected Files:** `client/src/components/layout/sidebar.tsx`
  - **Resolution:** Renamed section header `"Main Navigation"` to `"Navigation"`. Renamed `"Manage Project"` to `"Project Management"` and moved it under the `"Management"` section (alongside User Management, Team Management, and Supervisor Management). Renamed `"Setting"` to `"Account Setting"`.

- [x] **Misleading Import Success Message Fixed** — **COMPLETED**
  - **Affected Files:** `client/src/pages/system-management.tsx`
  - **Resolution:** Updated database restore/import success toast to `"Database restored and synchronized successfully."` and removed unnecessary forced logout and redirect to `/auth`, allowing active administrators to continue seamlessly while refreshing cached data in-place.

- [x] **Notification Preferences Database Persistence & Safekeeping** — **COMPLETED**
  - **Affected Files:** `server/routes/users.ts`, `server/db-storage.ts`, `server/db.ts`, `shared/schema.ts`, `client/src/pages/settings.tsx`
  - **Resolution:** Upgraded from in-memory cache to a dedicated PostgreSQL table `user_notification_preferences` with non-destructive idempotent table creation in `runMigrations()`, defensive copying on write and return to prevent caller mutation bugs, RESTful GET endpoint, and UI state synchronization. Zero-data-loss verified across existing database tables.

---

### v2.0.1 - Completed & Verified

- [x] **Project Technologies Full Visibility During Student Topic Selection (`/student-topics`, `/projects`)** — **COMPLETED**
  - **Affected Files:** `client/src/pages/student-topics.tsx`, `client/src/components/projects/topic-card.tsx`, `client/src/pages/projects.tsx`
  - **Resolution:** Removed single-line ellipsis truncation (`line-clamp-1`) which caused long technology stacks to be truncated with `...`. Rendered technologies as flexible, responsive badges/chips with word-break wrapping, ensuring students can clearly inspect all technologies involved in a project topic before selection.

- [x] **Universal Project Topic & Supervisor Reflection Across Dashboards & Accounts** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `server/routes/projects.ts`, `client/src/pages/dashboard.tsx`, `client/src/pages/projects.tsx`, `client/src/pages/student-groups.tsx`, `client/src/pages/manage-project.tsx`, `client/src/pages/supervisor-management.tsx`
  - **Resolution:** Fixed issue where Admin or Coordinator changes to project topics and supervisor assignments only reflected in the "Project Team" section. Resolved assigned group supervisor dynamically in `getStudentProjects`, prioritized assigned group supervisor in supervisor evaluations (`GET /api/projects/supervisor`), added "Assigned Project Topic" section in student groups, and added automated team project self-healing with real-time React Query cache invalidation across the app.

---

### v2.0.0 / v2 - Completed & Verified

- [x] **Supervisor Management Portal for Admins & Coordinators (`/supervisor-management`)** — **COMPLETED**
  - **Affected Files:** `client/src/App.tsx`, `client/src/pages/supervisor-management.tsx`, `client/src/components/layout/sidebar.tsx`, `client/src/components/layout/header.tsx`, `server/routes/admin.ts`, `server/routes/topics.ts`, `server/routes/groups.ts`, `server/db-storage.ts`
  - **Resolution:** Added dedicated Supervisor Management console allowing Administrators and Coordinators to inspect faculty supervisor profiles, topic submissions, team allotments, and mentorship loads with live metric tiles and cohort filtering.

- [x] **Direct Specific Group Allotment under Supervisor Topics & Safe Topic Unassignment** — **COMPLETED**
  - **Affected Files:** `server/routes/groups.ts`, `server/db-storage.ts`, `client/src/pages/supervisor-management.tsx`
  - **Resolution:** Added direct team assignment modal allowing Admins/Coordinators to assign specific student teams directly to specific topics under the submitting supervisor (`PATCH /api/student-groups/:groupId/topic`), along with one-click safe topic unassignment (`DELETE /api/student-groups/:groupId/topic`) preserving student group records and account integrity.

- [x] **Fully Reactive UI & Elimination of Horizontal Scroll for Manage/Edit/View Actions** — **COMPLETED**
  - **Affected Files:** `client/src/pages/supervisor-management.tsx`
  - **Resolution:** Replaced rigid multi-column table constraint with a default responsive **Cards View** reflowing smoothly across all viewports (mobile, tablet, laptop, desktop). Positioned Manage, Edit, and View actions prominently in the supervisor header, ensuring they are always visible without horizontal scrolling. Added a **Table View Toggle** with pinned sticky right actions for tabular review.

- [x] **Display All Submitted Topics Without Truncation** — **COMPLETED**
  - **Affected Files:** `client/src/pages/supervisor-management.tsx`
  - **Resolution:** Removed the two-topic truncation limit and collapse/expand toggle, directly mapping and displaying all submitted topics per supervisor with their associated team allotments, tech stack, and approval status.

---

### v1.9.7 - Completed & Verified

- [x] **Enrollment Number Conflict Detection & Resolution UI on Dashboard & User Management** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `server/routes/admin.ts`, `client/src/pages/dashboard.tsx`, `client/src/pages/user-management.tsx`, `shared/schema.ts`
  - **Resolution:** Implemented `GET /api/admin/enrollment-conflicts` and `POST /api/admin/resolve-enrollment-conflict`. On the Dashboard and in User Management, Administrators and Coordinators receive real-time conflict alert cards. In User Management, conflicted students are highlighted with amber left borders and badges across All Users and Students tables, with direct "Resolve" action buttons and a dedicated "Conflicts" directory tab. The resolution modal dynamically updates student enrollment numbers and aligns usernames with zero data loss.

- [x] **Admin Single User Creation Error (`POST /api/admin/users`)** — **COMPLETED**
  - **Affected Files:** `server/routes/admin.ts`, `server/db-storage.ts`
  - **Resolution:** Sanitized and normalized input payloads for manual user creation, ensuring proper default password generation, hashing, and avoiding constraint violations.

- [x] **Rename "Current supervisor" to "Tentative Supervisor"** — **COMPLETED**
  - **Affected Files:** `client/src/pages/manage-project.tsx`
  - **Resolution:** Renamed supervisor allotment labels in `/manage-project` to "Tentative Supervisor" to clearly communicate the academic status prior to final topic confirmation.

- [x] **Student Phone Numbers Backfilled and Exposed across System** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `client/src/pages/manage-project.tsx`, `client/src/pages/user-management.tsx`, `client/src/pages/supervisor-evaluations.tsx`, `client/src/pages/team-management.tsx`, `client/src/pages/projects.tsx`, `client/src/components/student-select.tsx`, `client/src/components/projects/project-table.tsx`
  - **Resolution:** Backfilled student phone numbers for 702 students from master institutional Excel sheets into `users.mobile` and exposed contact information to Administrators, Coordinators, and Supervisors.

- [x] **Change / Assign Project Topic for Teams in Manage Project** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `server/routes/groups.ts`, `client/src/pages/manage-project.tsx`
  - **Resolution:** Added `PATCH /api/student-groups/:groupId/topic` and an interactive "Change Topic" / "Assign Topic" modal in `/manage-project` with live topic search and course filtering. Automatically dispatches system notifications to team members upon topic reassignment.

---

### v1.9.6 - Completed & Verified

- [x] **Team Management Portal for Admins & Coordinators (`/team-management`)** — **COMPLETED**
  - **Affected Files:** `client/src/App.tsx`, `client/src/pages/team-management.tsx`, `client/src/components/layout/sidebar.tsx`, `client/src/components/layout/header.tsx`, `server/routes/groups.ts`, `server/db-storage.ts`
  - **Resolution:** Implemented a full-featured `/team-management` console accessible by Admins and Coordinators. Includes 5 status tabs (`All Teams`, `Pending Topics`, `Assigned Topics`, `With Supervisor`, `Without Supervisor`), global course filtering (BCA/MCA), live search across names, enrollments, topics, and supervisors, inline team editing (`PATCH /api/student-groups/:groupId`), member management (`POST /api/student-groups/:groupId/members` and `DELETE /api/student-groups/:groupId/members/:userId`), and team dissolution.

- [x] **Safe Team Dissolution with 100% Student User Account Retention** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `server/routes/groups.ts`, `client/src/pages/manage-project.tsx`, `client/src/pages/team-management.tsx`
  - **Resolution:** Added safe team dissolution (`DELETE /api/student-groups/:groupId`) which unlinks all student members (`users.groupId = null`), cleans up project milestones/assessments, sends automated notifications to members, and frees up students to join or form new teams while preserving their user accounts completely intact. Added confirmation dialogs in both `/team-management` and `/manage-project`.

- [x] **Decoupled & Optional Supervisor Allotment at Team Creation** — **COMPLETED**
  - **Affected Files:** `server/routes/groups.ts`, `client/src/pages/student-groups.tsx`, `client/src/components/create-team-dialog.tsx`
  - **Resolution:** Decoupled supervisor allotment from team creation to match academic procedures where supervisors are assigned upon topic selection. Made supervisor selection optional across student and administrator team creation forms, defaulted missing values to `null`, and updated supervisor assignment route to support unassigning.

---

### v1.9.5 - Completed & Verified

- [x] **Student Unable to Login After Admin/Coordinator Password Reset & Route Shadowing** — **COMPLETED**
  - **Affected Files:** `server/auth.ts`, `server/routes/admin.ts`, `client/src/lib/queryClient.ts`, `client/src/pages/auth-page.tsx`, `client/src/pages/user-management.tsx`, `client/src/hooks/use-auth.tsx`
  - **Root Cause Analysis:**
    1. Route Shadowing: `setupAuth()` in `server/auth.ts` registered `PATCH /api/admin/users/:id` (Admin-only) before `server/routes/admin.ts` mounted the intended Admin+Coordinator route.
    2. Coordinators received `403 Forbidden`, meaning user password changes by coordinators were rejected.
    3. Admins bypassed password hashing: the handler in `auth.ts` saved `req.body.password` directly in plaintext to the database.
    4. Plaintext passwords caused `comparePasswords()` to crash on `scryptAsync` due to `salt` being undefined (`TypeError: The "salt" argument must be of type string`). Because `/api/login` lacked error handling, the request hung or failed without a JSON response ("no error nothing, no response").
    5. `forcePasswordReset` was not cleared when passwords were reset by admins, threatening to trap students in the first-login dialog requiring their enrollment number.
  - **Resolution Implemented:**
    1. Consolidated all `/api/admin/users` routes (`POST`, `PATCH`, `DELETE`) into `server/routes/admin.ts`, removing duplicate shadowed routes from `server/auth.ts`.
    2. Added password hashing (`await hashPassword()`), validation (min 6 chars), and explicit `forcePasswordReset = false` clearing in `PATCH /api/admin/users/:id`.
    3. Updated `comparePasswords()` to gracefully evaluate both scrypt hashes and legacy plaintext passwords without throwing exceptions.
    4. Added automatic security migration in `LocalStrategy`: when a user with a plaintext password logs in, their password is automatically upgraded to an scrypt hash in the database.
    5. Added granular error codes (`USER_NOT_FOUND`, `INVALID_PASSWORD`, `ACCOUNT_DEACTIVATED`, `AUTH_INTERNAL_ERROR`, `SESSION_CREATION_FAILED`, etc.) across server and client for precise diagnostic telemetry.
    6. Updated `client/src/lib/queryClient.ts` with `ApiError` to parse JSON messages and error codes, and enhanced `client/src/pages/auth-page.tsx` with error banner telemetry.
    7. Added One-Click "Reset Password to Default" button for Admins and Coordinators in User Management (`POST /api/admin/users/:id/reset-password`):
       - Students: resets to their official `enrollmentNumber`.
       - Supervisors: resets to their official `empId`.
       - Automatically sets `forcePasswordReset: true` so the user is intercepted on their next login and prompted to choose a new secure password.
       - Enforces RBAC safety: Coordinators are strictly prevented from resetting Admin or Coordinator passwords (`FORBIDDEN_TARGET_STAFF`).
       - Sends notification to all system Administrators whenever a Coordinator performs a default password reset.
       - Action buttons available across All Users, Students, Supervisors tabs, and within the Edit User dialog.
    8. Login Screen Institutional Branding & Creator Attribution:
       - Added the official `Department_Logo.png` in a responsive framed container above the login card.
       - Updated the portal header typography to the university standard:
         - `(I.U.A.P.M.P)`
         - `Integral University Academic Project Management Portal`
         - `Department of Computer Application`
         - `INTEGRAL UNIVERSITY`
       - Added institutional footer at the bottom (plain text):
         - `❤️ Powered By : Binary Battalion.ai ❤️`
         - `💻 Designed and Developed by : SWETABH SINGH 💻`
    9. Registration Closed Frontend Layover:
       - Added a frontend overlay over the Register tab on the login page stating `"Registrations are closed as of now, Teams have already been allotted."`.
       - Clicking the Register tab or anywhere on the overlay displays a destructive toast notification informing the user that registrations are closed.
       - Implemented strictly on the frontend (`IS_REGISTRATION_OPEN = false`) with zero backend modifications, preserving the registration pipeline for future re-enabling.

---

### v1.9.4 - Completed & Verified

- [x] **Supervisor Search Bar in Admin & Coordinator Change Supervisor Dialog** — **COMPLETED**
  - **Affected Files:** `client/src/pages/manage-project.tsx`
  - **Resolution:** Refactored the supervisor reassignment interface to a single high-performance dialog equipped with a real-time search input. Admins and Coordinators can search across all 60+ supervisors by name, title prefix, department, designation, and email address, with visual selection states, current assignment indicators, and keyboard accessibility.

---

### v1.9.3 - Completed & Verified

- [x] **Supervisor Project section overhaul: show only own submitted topics & team details** — **COMPLETED**
  - **Affected Files:** `server/db-storage.ts`, `server/routes/projects.ts`, `client/src/pages/projects.tsx`
  - **Resolution:** Implemented `getSupervisorTopicsWithTeams(supervisorId)` query in `db-storage.ts` and `GET /api/projects/supervisor/my-topics` endpoint. Replaced multi-tab view with dedicated "My Topics & Teams" view displaying topic status, PUGID code, course, complexity, and allotted team details. General project topics catalog removed from supervisor view.

- [x] **Student Topic Selection Confirmation Popup** — **COMPLETED**
  - **Affected Files:** `client/src/pages/student-topics.tsx`
  - **Resolution:** Added `AlertDialog` confirmation dialog before BCA students can finalize selecting a topic, stating project title, group allotment, irreversibility warning, and coordinator contact instructions.

- [x] **Manage Project Tabs: Pending & Assigned for Admin & Coordinator** — **COMPLETED**
  - **Affected Files:** `client/src/pages/manage-project.tsx`
  - **Resolution:** Added two dedicated tabs (`Pending` for teams with no project selected and `Assigned` for teams with a project selected) with live count badges, status icons, and search filtering across both tabs.

---

### v1.9.2 - Completed & Verified

- [x] **As soon as start_server.bat runs for step 5, cmd closes instantly.** — **FIXED**
  - **Affected Files:** `start_server.bat`
  - **Root Cause Analysis:**
    - In Windows command prompt (`cmd.exe`), double quotes do not escape parentheses inside an `if (...)` compound block.
    - Step 5 contained rule names and echo statements with parentheses such as `(Port 3000)` and `(requires Administrator privileges)`.
    - `cmd.exe` parsed the first closing parenthesis `)` as terminating the `if errorlevel 1 (` block prematurely, causing a fatal syntax parsing error (`"" dir=in was unexpected at this time."`) that terminated the batch interpreter instantly before reaching `pause`.
  - **Resolution Implemented:**
    - Refactored Step 5 to use label-based control flow (`goto :fw_done`) instead of nested parenthesized `if/else` blocks.
    - Renamed the firewall rule to `APMS Server Port 3000` (removing parentheses).
    - Removed all unescaped parentheses from echo statements inside conditional blocks.

---

### v1.9.1 - Completed & Verified

- [x] **On Windows Server, the page isn't loading, just circular animation.** — **FIXED**
  - **Affected Files:** `server/index.ts`, `server/db.ts`, `server/db-storage.ts`, `client/index.html`, `client/src/lib/queryClient.ts`
  - **Root Cause Analysis:**
    1. In production mode, Helmet default headers included HSTS (`Strict-Transport-Security`) and CSP `upgrade-insecure-requests`, which forced browsers to upgrade plain HTTP requests to HTTPS on port 3000. This caused `/api/user`, dynamic chunk imports, and WebSockets to fail or hang on plain HTTP, leaving React `<Suspense fallback={<PageLoader />}>` indefinitely showing the circular spinner.
    2. `client/index.html` contained a synchronous `<script src="https://replit.com/public/js/replit-dev-banner.js">` that blocked HTML parsing or timed out on servers with restricted internet connectivity.
    3. Connecting to `localhost` on Node.js 18+ on Windows attempted IPv6 `::1` DNS resolution, which could hang or delay when PostgreSQL only listened on IPv4 `127.0.0.1`.
  - **Resolution Implemented:**
    1. Configured Helmet for local/LAN HTTP deployments (`contentSecurityPolicy: false`, `hsts: false`, `crossOriginResourcePolicy: { policy: "cross-origin" }`).
    2. Removed legacy third-party script from `client/index.html`.
    3. Normalized `localhost` to `127.0.0.1` in `server/db.ts` and `winenv`, and added `connectionTimeoutMillis: 5000` to `pg.Pool`.
    4. Added 15-second `AbortSignal` timeout handling to `apiRequest` and `getQueryFn` in `client/src/lib/queryClient.ts`.

- [x] **Local remote network PC are unable to access the site: http://192.168.6.11:3000.** — **FIXED**
  - **Affected Files:** `server/index.ts`, `start_server.bat`
  - **Root Cause Analysis:**
    1. `server.listen(Number(port))` omitted the host argument, causing Node on Windows to bind exclusively to `::` (IPv6), dropping inbound IPv4 connections from remote LAN devices.
    2. Windows Defender Firewall blocks inbound connections on port 3000 by default unless an Inbound Rule is added.
    3. Remote browsers receiving HSTS headers attempted to connect over HTTPS, causing `ERR_SSL_PROTOCOL_ERROR`.
  - **Resolution Implemented:**
    1. Updated `server.listen(Number(port), "0.0.0.0", ...)` in `server/index.ts` to bind to all IPv4 interfaces.
    2. Updated `start_server.bat` to automatically check and configure the inbound Windows Defender Firewall rule for TCP Port 3000 (`netsh advfirewall firewall add rule name="APMS Server (Port 3000)" dir=in action=allow protocol=TCP localport=3000`).
    3. Displayed local and LAN access URLs prominently in the startup batch console.

---

### v1.9.0 - Completed & Verified

- [x] **In student Account, No project mentor name (rename it as Supervisor) in Project teams Section.** — **FIXED**
  - **Affected Files:**
    - `client/src/pages/student-groups.tsx` (lines 203–216, 334–350, 413–439, 466, 505)
    - `client/src/pages/projects.tsx` (line 345)
    - `server/routes/groups.ts` (lines 227–250)
    - `server/db-storage.ts` (`getAllStudentGroups`, `getUserGroupMembership`)
  - **Root Cause Analysis:**
    1. **Outdated Terminology:** The student portal still used outdated terms: `"Project Mentor"` and `"Proposed Project Mentor"` instead of the system-standard term `"Supervisor"`.
    2. **Missing Supervisor UI Fallback:** All 154 auto-provisioned student teams in the database had `studentGroups.supervisorId` initialized to `null`. When `userGroup.supervisor` was `null`, `student-groups.tsx` rendered `{userGroup.supervisor?.firstName}` and avatar initials `{userGroup.supervisor?.firstName[0]}`, which evaluated to empty blank whitespace without any fallback indicator.
    3. **Missing Auto-Linkage on Topic Selection:** When a student team selected an approved project topic in `server/routes/projects.ts`, the server created records in `studentProjects`, but failed to set `studentGroups.supervisorId = topic.submittedById`.
    4. **Storage Fallback Resolution Gap:** If `studentGroups.supervisorId` was `null`, neither `GET /api/student-groups/my-group` nor `storage.getAllStudentGroups()` inspected the group's members' assigned project topics in `studentProjects` to dynamically resolve the supervisor.
  - **Resolution Implemented:**
    1. Standardized all UI labels in `client/src/pages/student-groups.tsx` and `client/src/pages/projects.tsx` from `"Project Mentor"` / `"Proposed Project Mentor"` to `"Supervisor"`.
    2. Implemented defensive conditional rendering in `client/src/pages/student-groups.tsx`:
       - When `userGroup.supervisor` exists: renders supervisor initials avatar, full name, department/designation, and email.
       - When `userGroup.supervisor` is `null`: renders an informative placeholder card with an amber/outline `<Badge>Not Assigned</Badge>` and explanatory guidance.
    3. Updated `server/routes/projects.ts` to automatically synchronize `studentGroups.supervisorId = topic.submittedById` upon topic selection.
    4. Added dynamic fallback resolution and database self-healing in both `server/routes/groups.ts` (`GET /api/student-groups/my-group`) and `server/db-storage.ts` (`getAllStudentGroups`).

- [x] **the topic section is completely empty in student section.** — **FIXED**
  - **Affected Files:**
    - `client/src/pages/student-topics.tsx` (lines 61–66, 148–152, 215–236)
    - `client/src/pages/projects.tsx` (lines 39–47)
    - `client/src/pages/dashboard.tsx` (line 180)
    - `server/routes/topics.ts` (lines 32–48)
  - **Root Cause Analysis:**
    1. **TanStack Query Key Collision & Cache Shape Corruption:**
       - In `client/src/pages/projects.tsx`, `useQuery` used `queryKey: ["/api/topics/approved"]` (when course was default), returning a flat array `ProjectTopic[]`.
       - In `client/src/pages/student-topics.tsx`, `useQuery` used the exact same key `["/api/topics/approved"]`, but expected an object `ApprovedTopicsResponse` (`{ hasSelectedTopic, myTopic, availableTopics, takenTopics }`).
       - Cache sharing caused `student-topics.tsx` to read the cached flat array, where `topicsData.availableTopics` was `undefined`, defaulting to `[]` and rendering: *"No available topics at the moment. All topics have been taken."*
    2. **Dashboard Navigation Mismatch:** On `client/src/pages/dashboard.tsx` line 180, "Browse Topics" linked to `<Link href="/topics">` (supervisor-only page where queries were disabled for students) instead of `<Link href="/student-topics">`.
    3. **Course Isolation & Case Sensitivity:** In `server/routes/topics.ts`, unsanitized student course strings could result in empty array responses.
  - **Resolution Implemented:**
    1. Isolated query keys: `client/src/pages/projects.tsx` now uses `[`/api/projects/approved-topics${getCourseQuery() ? `?${getCourseQuery()}` : ''}`]`, and `client/src/pages/student-topics.tsx` uses dedicated key `["/api/topics/approved", "student"]` with an explicit `queryFn`.
    2. Defensively normalized `topicsData` in `student-topics.tsx` to support both flat array and categorized object cache structures.
    3. Corrected dashboard link to `<Link href="/student-topics">`.
    4. Sanitized and normalized course filtering in `server/routes/topics.ts` (`studentCourse = ((req.user as any).course || '').trim().toUpperCase()`).

- [x] **in admin and coordinator acc, even after selecting the project, under the manage project section the assigned supervisor is says not assigned even after assigning them.** — **FIXED**
  - **Affected Files:**
    - `server/routes/projects.ts` (lines 88–98)
    - `server/db-storage.ts` (`getAllStudentGroups`, lines 528–554)
    - `server/routes/groups.ts` (lines 292–340)
    - `client/src/pages/manage-project.tsx` (lines 40–72, 149–163, 219–235)
  - **Root Cause Analysis:**
    1. **Missing Group Supervisor Sync on Topic Selection:**
       - In `server/routes/projects.ts` (POST `/api/projects`), when students select a project topic, the server executes `storage.createStudentProject(...)` for all team members, but never updates `studentGroups.supervisorId`.
       - Because `studentGroups.supervisorId` remains `NULL`, the Manage Project page (`/manage-project`) reads `group.supervisor === null`, displaying: `Current Supervisor: Not Assigned`.
    2. **Storage Gap in `getAllStudentGroups()`:**
       - In `server/db-storage.ts`, `getAllStudentGroups()` loads `group.supervisorId`. If it is `null`, it does not check if any member of the group has an active project in `studentProjects` with a supervisor who proposed the topic.
    3. **Query Invalidation Key Mismatch on Supervisor Reassignment:**
       - In `client/src/pages/manage-project.tsx`, the groups query key includes dynamic course query params: `[`/api/student-groups/all${getCourseQuery() ? `?${getCourseQuery()}` : ''}`]` (e.g., `["/api/student-groups/all?course=BCA"]`).
       - In `changeSupervisorMutation.onSuccess` (line 61), it calls:
         `queryClient.invalidateQueries({ queryKey: ["/api/student-groups/all"] });`
       - TanStack Query exact prefix matching treats `"/api/student-groups/all?course=BCA"` as a distinct string. Exact array key matching fails, so the query is never invalidated or re-fetched.
       - Consequently, even after an admin assigns a supervisor via the dialog and the backend updates successfully, the UI continues to display `Not Assigned` without updating.
    4. **Historical Database Sync:**
       - Existing groups that already selected a topic (e.g. Group 1 with Topic 2023, submitted by Supervisor 720 Ms. Fiza Afreen) currently have `supervisorId = null` in the `student_groups` table.
  - **Resolution Implemented:**
    1. In `server/routes/projects.ts`, automatically synchronized `studentGroups.supervisorId = topic.submittedById` whenever a topic is selected.
    2. In `server/db-storage.ts` (`getAllStudentGroups()`) and `server/routes/groups.ts`, added fallback resolution: if `group.supervisorId` is `null`, it looks up whether group members have an active project in `studentProjects`, resolves the supervisor from `topic.submittedById`, and self-heals the group record in PostgreSQL.
    3. In `client/src/pages/manage-project.tsx`, switched to predicate-based query invalidation (`key.startsWith('/api/student-groups')` and `key.startsWith('/api/projects')`), ensuring all parameterized queries instantly refresh when a supervisor is reassigned.
    4. Added automated end-to-end regression test suite (`scripts/verify_priority_bug_fixes.ts`) to `npm test`.

- [x] **In Student account, Project section must show only their selected project progress and detail** — **FIXED**
  - **Affected Files:** `client/src/pages/projects.tsx`
  - **Resolution:** For student users (`user.role === UserRole.STUDENT`), bypassed supervisor/admin `<Tabs>` and topic catalog exploration. Isolated view directly renders the student's selected project details, milestone timeline (5 phases), supervisor contact card, and team roster. When no project is selected, presents an informative empty state guiding the student to `/student-topics`. Query for approved topics is disabled for students on this page, saving bandwidth.

- [x] **In Student account, Topic section must see both available and unavailable topics** — **FIXED**
  - **Affected Files:** `client/src/pages/student-topics.tsx`
  - **Resolution:** Added live search filtering (title, PUGID, tech stack, description) and filter tabs (`All Topics`, `Available`, `Unavailable`). In both scenarios (whether the student already selected a topic or hasn't yet), both available and taken topics are listed with distinct colored status badges (`Available` in emerald, `Unavailable / Taken` in red/amber).

- [x] **Topic Card Expandability (descriptions cropped with line-clamp-3)** — **FIXED**
  - **Affected Files:** `client/src/components/projects/topic-card.tsx`, `client/src/pages/student-topics.tsx`
  - **Resolution:** Made topic cards interactive and clickable. Clicking anywhere on the card or the "Read full description" toggle smoothly expands the card to show unabridged text with `whitespace-pre-line text-foreground/90 leading-relaxed`. Added `e.stopPropagation()` on action buttons to prevent accidental card toggles.

- [x] **Admin account and Coordinator account doesn’t show anything about selected project. The Track progress section is empty and projects section doesn’t show student project.** — **FIXED**
  - **Affected Files:**
    - `server/db-storage.ts` (`getAllProjects`, `getPaginatedProjects`, `getAllStudentGroups`)
    - `server/routes/projects.ts` (GET `/api/projects`)
    - `server/routes/users.ts` (GET `/api/supervisors`)
    - `client/src/pages/projects.tsx` (default active tab & data fetching)
    - `client/src/pages/track-progress.tsx` (queryFn with `apiRequest`, 8-column table with supervisor details, multi-tab support)
    - `client/src/pages/manage-project.tsx` (team selected project card, supervisor prefix)
    - `client/src/components/projects/project-table.tsx` (supervisor prefix & department display)
    - `client/src/hooks/use-auth.tsx` (query cache purge on login)
    - `client/src/lib/queryClient.ts` (default staleTime 5s)
    - `scripts/verify_priority_bug_fixes.ts` & `scripts/verify_bulk_topic_onboarding.ts` (scoped cleanup to prevent wiping DB student projects)
  - **Root Cause Analysis:**
    1. **Unscoped Test Script Deletions:** `scripts/verify_priority_bug_fixes.ts` and `scripts/verify_bulk_topic_onboarding.ts` unconditionally ran `await db.delete(studentProjects);` whenever `npm test` was executed. This wiped all active student projects across the entire system behind the scenes.
    2. **Default Tab Mismatch on Projects Page:** `/projects` defaulted to `<Tabs defaultValue="topics">` for all non-students, showing Topic Proposals instead of student projects by default.
    3. **Uncredentialed / Misconfigured Axios Fetching:** In `client/src/pages/track-progress.tsx`, raw `axios.get` was used instead of `apiRequest`, risking missing session cookies and returning truncated paginated shapes without parsing.
    4. **Unsynchronized Supervisor Allotment in Projects Query:** `getPaginatedProjects` previously only checked `topic.submittedById`. If a team was reassigned to a new supervisor by the Coordinator, `getPaginatedProjects` did not resolve the group's allotted supervisor.
    5. **Stale Query Cache Across Sessions:** `staleTime` was set to `Infinity` and `queryClient.clear()` was only called on logout, allowing stale query responses from prior logins to persist across accounts.
  - **Resolution Implemented:**
    1. Scoped test cleanups: Replaced wholesale `await db.delete(studentProjects);` with isolated, test-member-only deletes (`inArray(...)`), guaranteeing real student projects are never deleted by test suites.
    2. Changed default tab in `client/src/pages/projects.tsx` so Admin and Coordinator immediately land on the "Student Projects" table (`defaultValue={user?.role === UserRole.SUPERVISOR ? "topics" : "projects"}`).
    3. Refactored `client/src/pages/track-progress.tsx` to use authenticated `apiRequest`, fetch `limit=all`, and render a rich 8-column table with student name, enrollment number, PUGID code, topic title, assigned supervisor (with prefix and department), progress bar, and working details modal.
    4. Enhanced `getAllProjects()` and `getPaginatedProjects()` in `server/db-storage.ts` to resolve group supervisor from `studentGroupMembers` + `studentGroups.supervisorId` with fallback to `projectTopics.submittedById`, populating full supervisor contact details (prefix, name, department, designation).
    5. Upgraded `client/src/pages/manage-project.tsx` to display each team's selected project badge (e.g. `PUGID26001`), topic title, status, and formatted supervisor name with honorific prefix.
    6. Added `queryClient.clear()` on login and set `staleTime: 5000` to guarantee fresh data synchronization across page navigations and account switches.
    7. Verified with comprehensive test script (`scripts/verify_admin_coordinator_projects.ts`) and full test suite (`npm test`).

---

### v1.6.0 - Completed & Security Audit

#### Critical Security Fixes
- [x] **Privilege Escalation via `/auth/register`** — `server/routes/auth.ts` — **FIXED**
  The duplicate registration endpoint performed **no role validation**: any anonymous caller could `POST /auth/register` with `"role": "admin"` and gain full administrator access. The primary `/api/register` route correctly enforces the single-Admin/single-Coordinator rule, but this shadow surface bypassed it entirely.
  *Resolution:* `/auth/register` deleted. All registration now flows through `/api/register` exclusively.

- [x] **Password Hash Exposure via `/auth/login`** — `server/routes/auth.ts` — **FIXED**
  Returned `{ user: req.user }` — the raw database row **including the scrypt password hash**.
  *Resolution:* Response now strips the `password` field. (Kept for dev/test script compatibility; the client uses `/api/login`.)

- [x] **Unauthenticated Supervisor Enumeration with Hashes** — `server/routes/users.ts` — **FIXED**
  `GET /api/supervisors` had no auth guard and returned complete user rows. Anyone on the network — no login required — could enumerate every supervisor's username, email, and password hash.
  *Resolution:* Endpoint now requires authentication (students still have access for team formation) and returns only `{ id, firstName, lastName, email }`.

- [x] **Progress IDOR** — `server/routes/projects.ts` — **FIXED**
  `PUT /api/projects/:id/progress` checked only that *some* user was logged in — any authenticated user could set any project's progress by ID.
  *Resolution:* Now requires authentication plus role-based ownership: the project owner (student), the supervising faculty (topic proposer **or** current group supervisor), or Coordinator/Admin. Removed the request-body console logging.

#### High Priority Security & Stability Fixes
- [x] **Notification Inbox Is Non-Functional End-to-End** — multiple files — **FIXED**
  There was no `GET /api/notifications` endpoint anywhere on the server, yet the WebSocket hook invalidated that exact query key, and both the `/notifications` page and header bell rendered hardcoded mock arrays. Real notifications persisted to the DB but were never visible except as transient ContextPill toasts.
  *Resolution:* Added `GET /api/notifications`, `PATCH /api/notifications/:id/read` (ownership-enforced), `POST /api/notifications/read-all`, and `DELETE /api/notifications`. Storage gained `markNotificationAsReadForUser`, `markAllNotificationsAsRead`, and `deleteAllNotificationsForUser`. Both UI components now use TanStack Query against the live API; live WebSocket pushes still invalidate the cache.

- [x] **WebSocket Identity Spoofing** — `server/websocket.ts` — **FIXED**
  Clients self-declared identity via `/ws?userId=N` with zero verification — anyone could subscribe to another user's real-time notifications.
  *Resolution:* The handshake now validates the signed `connect.sid` session cookie against the PostgreSQL session store (timing-safe un-signing, same secret as `setupAuth`) and derives the userId server-side. The query parameter is ignored; unauthenticated handshakes are closed with code 1008.

- [x] **Unauthenticated Dashboard Statistics** — `server/routes/stats.ts` — **FIXED** *(found during the follow-up audit)*
  `GET /api/stats` had no auth guard, leaking institution-wide statistics (student counts, project progress, department stats) to anonymous users.
  *Resolution:* Added `isAuthenticatedRequest` guard (all roles may read; data is course-filtered per existing logic).

#### Medium Priority Fixes
- [x] **Anonymous Access to Approved Topics List** — `server/routes/topics.ts:24` — **FIXED**
  `GET /api/topics/approved` previously served topics to unauthenticated callers.
  *Resolution:* Added `isAuthenticatedRequest` check requiring active authentication. Strict course isolation for students and private cache-control headers are enforced.

- [x] **Bulk Upload Dispatcher Error (`dispatcher.useMemo`)** — `client/src/components/admin/bulk-onboarding-modal.tsx` — **FIXED**
  Submitting an Excel file for bulk upload intermittently crashed with `null is not an object (evaluating 'dispatcher.useMemo')` due to rapid re-renders of Radix UI context hooks during Server-Sent Event (SSE) streaming updates.
  *Resolution:* Replaced Radix progress and switch with lightweight accessible native components, consolidated streaming progress into an atomic state object, and added Vite `dedupe: ["react", "react-dom"]`.

- [x] **User Management Truncating Accounts (Page Limit = 50)** — `server/routes/admin.ts` & `client/src/pages/user-management.tsx` — **FIXED**
  User Management only showed 50 accounts even though 700+ users were present in the database, because `GET /api/users` applied an unrequested default pagination limit.
  *Resolution:* Modified `GET /api/users` to return all accounts if pagination is not explicitly requested or `limit=all` is specified. User Management now requests all accounts and displays live tab counters.

- [x] **Course Filter (BCA / MCA) Returning Zero Accounts & Groups** — `server/db-storage.ts` & `server/routes/groups.ts` — **FIXED**
  Selecting "BCA" or "MCA" in the header course filter returned 0 student groups and 0 accounts because member courses were missing from SQL projections and course matching was case-sensitive.
  *Resolution:* Included member course in `getAllStudentGroups()` projection, added case-insensitive matching across users and groups, and preserved admin accounts in user queries.

- [x] **Coordinator User-Edits Silently Fail (Route Shadowing)** — `server/auth.ts` vs `server/routes/admin.ts` — **FIXED**
  `setupAuth()` registered `PATCH /api/admin/users/:id` (Admin-only) at app level **before** `registerRoutes()` mounted the intended Admin+Coordinator version. Express matched the first handler, causing Coordinator edits to return 403 and Admin edits to bypass password hashing.
  *Resolution:* Removed redundant routes from `server/auth.ts` and consolidated `POST`, `PATCH`, and `DELETE /api/admin/users` into `server/routes/admin.ts` with proper password hashing, length validation, `forcePasswordReset` clearing, and coordinator guardrails.

#### Hard Reset & Backup Integrity
- [x] **True Fresh-Install Reset** — Transactional `TRUNCATE ... RESTART IDENTITY`; sequences restart at 1; default admin recreated via canonical seeding; live WebSocket sockets disconnected; admin password verified before wipe; session destroyed + cookie cleared.
- [x] **Import Safety** — Sequences re-synced past imported `MAX(id)` (no silent PK collisions); importer session preserved.

#### Production Deployment (Windows Server)
- [x] **Fail-Fast Schema Verification** — Startup now verifies all 9 core tables exist; a fresh database no longer boots into a broken state (`relation "users" does not exist`).
- [x] **Unified DB Configuration** — `DATABASE_URL` is the single source of truth across the runtime, drizzle-kit, and bootstrap tooling; `DB_*` variables supported as fallback. Split-brain (schema tooling and server targeting different databases) is impossible by construction.
- [x] **`npm run db:ensure`** — Non-destructive bootstrap: connectivity diagnostics, schema creation only when missing, safe schema sync on updates.
- [x] **One-Click `start_server.bat`** — Node check, `.env` bootstrap, dependency install, database preparation, build, and start with full error trapping (previous version could not chain commands).

---

### v1.4.1 Hotfixes

#### Bug Fixes
- [x] **Frontend Array Mapping Crash (`.map is not a function`)**: Fixed a downstream bug caused by v1.4.0 server-side pagination. Frontend tables (`projects.tsx`, `user-management.tsx`, `track-progress.tsx`, etc.) were expecting arrays but received `PaginatedResponse` objects. Updated the React Query `queryFn` extractors to safely parse `.data || data`.
- [x] **Vite Build Configuration Error**: Fixed a build failure caused by `react-router-dom` missing from dependencies despite being included in `vite.config.ts` manual chunks. Replaced with `wouter` to match the project's actual router.

---

### v1.4.0

#### MCA Topic Selection Workflow
- [x] **MCA Student Suggestions** — MCA students can now propose multiple topics directly to their assigned supervisor.
- [x] **Supervisor Endorsement** — Supervisors have a dedicated tab to review, endorse, or reject topics proposed by their MCA students.
- [x] **Auto-Project Assignment** — When a Coordinator or Admin approves an endorsed MCA topic, the system automatically transitions the project status to active.

#### Performance
- [x] **Server-Side Pagination** — Implemented for large list endpoints to reduce payload size.
- [x] **API Response Caching** — Added `Cache-Control` headers for read-heavy endpoints like `/api/topics/approved`.
- [x] **Bundle Size Optimization** — Audited and optimized client bundle dependencies.

#### Database and ORM
- [x] **N+1 Query Problem** — Replaced `Promise.all` loops with Drizzle ORM `leftJoin` and `innerJoin` in data access methods (e.g. `getStudentProjects`, `getPendingTopics`).
- [x] **Database Indexing** — Added single and composite indexes on frequently queried columns (`username`, `email`, `status`+`is_deleted`) to significantly improve read performance.

---

### v1.3.0

#### Course Segregation & Project Team Management
- [x] **Strict Size Constraints** — BCA student teams restricted to 2-5 members; MCA student teams restricted to 1-2 members.
- **Course Isolation** — Implemented strict course isolation so BCA students can only group with BCA students, and MCA with MCA.
- [x] **Member Management API** — New `PATCH /api/student-groups/:groupId/members` allows Admins, Coordinators, and the designated Supervisor to edit team memberships globally.
- [x] **Management UI Overhaul** — Added a "Create Team" and "Manage Members" Dialog in the `manage-project` page, providing Admins/Coordinators powerful autocomplete search tools for team curation.
- [x] **Real-Time Edit Notifications** — Added WebSocket notifications to Admins, Coordinators, and the Team Supervisor whenever a team's members are edited.

#### Frontend Architecture & Accessibility
- [x] **Accessibility (a11y)** — Audited the app for WCAG compliance, ensured proper ARIA labels on all interactive elements (icon buttons, search inputs), validated keyboard navigation support, and verified sufficient color contrast ratios.

---

### v1.2.0

#### Manage Project & Supervisor Allotment
- [x] **Manage Project Page** — New standalone page (`/manage-project`) for Admins and Coordinators to view all student groups, their members, and assigned supervisors.
- [x] **Manual Supervisor Reassignment** — Admins and Coordinators can change the supervisor assigned to any student group via a "Change Supervisor" dialog with a dropdown of all available supervisors.
- [x] **Reassignment Notifications** — Both the newly assigned and previously assigned supervisors receive real-time notifications when a reassignment occurs.
- [x] **Backend APIs** — Added `GET /api/student-groups` and `PATCH /api/student-groups/:groupId/supervisor` endpoints (Admin/Coordinator only).
- [x] **Sidebar Navigation** — Added "Manage Project" link under Main Navigation for Admin/Coordinator roles.

---

### v1.1.2

#### UX & Feature Enhancements
- [x] **Real-Time Notifications** — Added real-time notifications via WebSockets. Replaced polling mechanism with instant updates. Implemented role-based routing (e.g. students don't see topic approvals; admins see coordinator modifications).
- [x] **Interactive Dashboard Widgets** — StatsCards are now clickable, routing users directly to respective detail pages with hover animations.
- [x] **UI & Theming Revamp** — Overhauled the color palette for AAA high-contrast standards. Created a unified slate-based color scheme across Light and Dark themes.

#### Terminology & Deployment
- [x] **Terminology Refactoring** — Renamed "Faculty" and "Teacher" keywords to "Supervisor" throughout the entire system (DB columns, roles, UI components, API endpoints).
- [x] **Windows Server Deployment** — Created `start_server.bat` for one-click production deployments on Windows.

---

### v1.0.1

#### Security Enhancements
- [x] **Rate Limiting** — Added `express-rate-limit` on `/api/login` and `/api/register` (5 requests per 15-min window per IP).
- [x] **Security Headers** — Integrated `helmet` middleware for robust HTTP headers (X-Frame-Options, HSTS, CSP in production, etc.).

#### Database and ORM
- [x] **Soft Deletes** — Implemented `is_deleted` boolean on `users` and `project_topics` tables. `deleteUser()` and `deleteProjectTopic()` now perform `UPDATE ... SET is_deleted = true` instead of `DELETE`. All query methods filter out soft-deleted records.
- [x] **Migration Pipeline** — Stripped broken file-based migrator in `db.ts` and formally standardized on `drizzle-kit push` for schema synchronization.

#### Frontend Architecture
- [x] **Error Boundaries** — Created a global `ErrorBoundary` component wrapping the entire app in `App.tsx`. Unhandled JS errors now show a styled fallback UI with a retry button instead of crashing the page.
- [x] **Optimistic UI Updates** — Approve and Reject mutations on the Topic Approval page now use TanStack Query's `onMutate` for instant cache updates with automatic rollback on failure.
