# Security Policy

This document outlines the security policies, supported versions, protective measures, and vulnerability reporting procedures for the Academic Project Management System (APMS).

---

## 📋 Table of Contents

- [Supported Versions](#supported-versions)
- [Security Posture (v2.4.5)](#security-posture-v245)
  - [Authentication & Cryptography](#authentication--cryptography)
  - [Access Control & Authorization](#access-control--authorization)
  - [Network & Infrastructure Security](#network--infrastructure-security)
  - [Data Protection & Account Retention](#data-protection--account-retention)
- [Known Open Security Findings (Audit 2026-12-21)](#known-open-security-findings-audit-2026-12-21)
- [Reporting a Vulnerability](#reporting-a-vulnerability)

---

## Supported Versions

Currently, the following versions of this project are actively supported with security updates:

| Version | Supported | Notes |
|:---|:---:|:---|
| **v2.x** | ✅ | Actively supported (Current release: v2.4.5) |
| **v1.9.x** | ✅ | Critical security maintenance |
| **v1.8.x** | ✅ | Legacy security maintenance |
| **< v1.8** | ❌ | Unsupported; please upgrade to v2.x |

---

## Security Posture (v2.4.5)

IU-APMP ships with the following protections in place:

### Authentication & Cryptography
- **Authentication & Cryptography** — Passport.js local strategy with scrypt password hashing; PostgreSQL-backed sessions (`connect-pg-simple`) with a 15-minute rolling inactivity expiry.
- **Strict Scrypt-Only Verification** — `comparePasswords()` (`server/auth.ts`) strictly evaluates `SCRYPT_HASH_PATTERN` values using `scrypt` + `timingSafeEqual` and rejects any non-scrypt string (`return false`) with zero plaintext fallback.
- **Server-Side Registration Gate** — `POST /api/register` is gated behind `ALLOW_SELF_REGISTRATION === "true"` (returning `403` otherwise), validated with a strict Zod allowlist, and forces `role: UserRole.STUDENT`; the client hides registration inputs when closed.
- **Session Secret & Initial Admin Password Hardening** — `getSessionSecret()` rejects known placeholders and secrets shorter than 32 characters in production. `initializeDefaultUser()` supports `ADMIN_INITIAL_PASSWORD` override and logs a warning if using the fallback default.
- **Default Password Reset with Strict RBAC Protection** — One-click password reset endpoint (`POST /api/admin/users/:id/reset-password`) sets credentials to official identifiers (students: enrollment number, supervisors: employee ID) and flags `forcePasswordReset: true`. Coordinators are strictly forbidden from modifying or resetting Admin/Coordinator accounts (`FORBIDDEN_TARGET_STAFF`), and all staff resets trigger instant audit notifications to Administrators.
- **First-Login Password Reset Interceptor** — Accounts provisioned via Excel or default reset are flagged with `forcePasswordReset: true`. Operational APIs (topic browsing, team interactions, submissions) are intercepted with HTTP 403 `PASSWORD_RESET_REQUIRED` and frontend non-dismissible modals until default credentials are replaced.
- **Uniform Login Errors & PII Stripping** — Failed logins return a uniform `401` `{ message: "Invalid username or password", code: "INVALID_CREDENTIALS" }` response (preventing username/account-status enumeration), and a centralized Express error handler prevents internal stack trace leakage while logging diagnostics server-side. Storage-level `stripSensitiveUserFields()` and route-level `sanitizeUser` / `sanitizePublicUser` / `sanitizeTopic` / `sanitizeProject` helpers strip `password` hashes and internal auth fields from all profile, topic, project, report, and group API responses.

### Access Control & Authorization
- **Authorization & IDOR Protection** — Role-based access control (Admin / Coordinator / Supervisor / Student) enforced server-side via `requireRole()` plus per-resource ownership checks (`DBStorage.isSupervisorForProject()` for assessments, progress, and `GET /api/reports/projects/:id`; supervised-scope filtering on `GET /api/projects`; auth and student-draft checks on `GET /api/topics/:id`; and centralized positive-integer path parameter validation via `parsePositiveIntParam()`). Coordinators are also blocked from modifying `COORDINATOR` accounts or assigning the `COORDINATOR` role, and admin user create/update routes use explicit field allowlists.
- **Atomic Group Invite Safety** — `acceptGroupInvite()` runs inside `db.transaction` verifying a pending invite, single-group membership, `maxSize`, and course match; `rejectGroupInvite()` deletes only `status = 'pending'` rows and never wipes active projects or assessments.
- **Single-Team Integrity & Concurrency Guard** — Partial unique database index (`idx_student_group_members_unique_accepted` on `student_group_members(user_id) WHERE status = 'accepted'`) guarantees at the database level that a student can never concurrently belong to multiple accepted teams.
- **Consolidated Route Authorization & Shadowing Elimination** — User management routes (`POST`, `PATCH`, `DELETE` under `/api/admin/users`) are strictly consolidated into `server/routes/admin.ts` with explicit RBAC checks, eliminating route-shadowing vulnerabilities.
- **Strict Cohort/Program Isolation** — BCA and MCA topic visibility, team rosters, and proposal catalogs are strictly partitioned; students are isolated to their registered curriculum to prevent cross-cohort data leakage.
- **Team Access Control, Safe Dissolution & Account Retention** — Students and Supervisors are prohibited from modifying or leaving project teams. Only Administrators and Coordinators have authorization to modify team rosters, reassign supervisor mentorship, or dissolve teams. Team dissolution strictly retains member student user accounts intact without data loss, safely unlinking team associations and milestones so students remain active and eligible for future team allotment.
- **Supervisor Mentorship Conflict Prevention & Isolation** — Strict integrity validation on group-to-topic and group-to-supervisor relationships detects and alerts when a team's supervisor is changed without updating project ownership. Dual-action resolution enforces either isolated topic cloning (`PUGID26xxx`) or clean topic ownership migration, maintaining database referential integrity and preventing unauthorized cross-supervisor data access.
- **Role-Scoped Telemetry, Activity Feeds & Student GitHub Visibility** — `GET /api/stats`, `GET /api/activities`, and student GitHub visibility checks (`DBStorage.getSupervisedStudentIds()`) isolate faculty supervisors strictly to their mentored groups/topics and restrict student activity streams so students never observe other students' evaluation scores.
- **Read-Only Git Repositories Governance (`/git-repositories`, v2.4.5)** — Restricted to `ADMIN` and `COORDINATOR` roles via `ProtectedRoute`; consumes only existing read-only `GET /api/users` and `GET /api/student-groups` endpoints with zero database write surface, enforces `https:`-only GitHub links via `getSafeGithubUrl()`, and applies CSV formula-injection neutralization (`[=+\-@\t\r]`) on client-side exports.

### Network & Infrastructure Security
- **Rate Limiting, Proxy Trust & Cookie Security** — `express-rate-limit` (`authLimiter`) protects `/api/login`, `/api/register`, and legacy `/auth/login` (30 failed attempts / 15 min window with `skipSuccessfulRequests`); `app.set("trust proxy", 1)` is enabled only when `TRUST_PROXY=1`; session cookies explicitly set `httpOnly: true`, `sameSite: "lax"`, and `secure: process.env.COOKIE_SECURE === "true"`.
- **PostgreSQL TLS Verification** — Production database configs enforce `rejectUnauthorized: true` with optional `DB_SSL_CA` (`server/config/database.js` and `server/db.ts` when `DB_SSL=true`).
- **Session Secret & Log Hygiene** — Centralized `getSessionSecret()` strictly requires `SESSION_SECRET` in production without hardcoded fallback literals and generates an ephemeral per-process secret in local development; API request logs omit full JSON response PII payloads.
- **Security Headers & Network Hardening** — Helmet middleware with intranet/LAN-calibrated cross-origin policies, private caching headers on sensitive endpoints, and host adapter binding (`0.0.0.0`).
- **Session-Authenticated WebSockets (CSWSH & Status Checks)** — Real-time notification sockets validate the signed session cookie server-side, verify `Origin` host against `Host` in `verifyClient` (allowing absent `Origin` for non-browser clients), and reject missing, `isDeleted`, or `forcePasswordReset` users with close code `1008`.

### Data Protection & Account Retention
- **Soft Deletes** — Users and topics are retained via an `is_deleted` flag; queries filter them automatically.
- **Hardened Destructive Operations & Upload Bounds** — Database reset and backup import (`POST /api/admin/import`) require the admin to re-enter their password (verified against the scrypt hash via `comparePasswords`); reset fully destroys the server session afterward. Backup imports validate all 9 table arrays, user roles, and GitHub URLs pre-`TRUNCATE`. Uploads enforce extension allowlists (`.zip`, `.json`, `.xlsx`, `.xls`), ZIP bomb bounds (50 entries, 50MB uncompressed, path traversal & entry allowlist checks on both server and client), and Excel parser caps (max 10 sheets, 10,000 rows per sheet).

---

## Known Open Security Findings (Audit 2026-12-21, v2.4.5)

The **v2.4.3** patch (cleared all 5 critical advisories, untracked `winenv`/`AccDet.txt`, hardened `start-network.sh`, removed plaintext password fallback, migrated client Excel exports to `exceljs`) and **v2.4.4** (Medium & Low security hardening pass) resolved all code-level Critical, Medium, and Low items tracked in [Fixes_required.md](./Fixes_required.md) (CSP/CORP, `1mb` global JSON limit, global error handler, session regeneration/revocation, `isDeleted`/`forcePasswordReset` checks, uniform `INVALID_CREDENTIALS` login responses, strict Zod schemas & `min(8).max(128)` passwords, `0..100` assessment scores, `https://` GitHub URL checks, course & GitHub PII isolation, supervisor delete/direct-topic checks, server Excel formula neutralization, `0o600`/`0o700` backup permissions, `generateSqlDump` escaping/column mapping, `execFile` CLI backup/restore scripts, hardcoded PII removal, opt-in seed credential file, restricted Vite `allowedHosts`, and `ChartStyle` CSS sanitization).

Remaining open items are tracked in [Fixes_required.md](./Fixes_required.md):
- **Dependencies (`npm audit`):** `22` total (`0 critical`, `6 high`, `14 moderate`, `2 low`; `16` in prod deps). Remaining highs: `xlsx@0.18.5` (legacy server `.xls` parsers only; no npm fix), `unzipper`/`exceljs` (transitive downgrade trap), `picomatch` (`tailwindcss@3`), and `zod` (`3 → 4` major migration).
- **Credential Rotation & Deployment:** Rotate credentials formerly committed in `winenv` / `AccDet.txt` and scrub Git history if public; terminate TLS at a reverse proxy with `ENABLE_HSTS=true` / `COOKIE_SECURE=true` and encrypt backup files at rest where required by host policy.

---

## Reporting a Vulnerability

We take the security of our project seriously. If you discover a security vulnerability, please follow these steps:

1. **Do not open a public issue.** This ensures the vulnerability is not exploited before a patch is available.
2. Report the vulnerability privately by opening a **Draft Security Advisory** on GitHub (`https://github.com/SwetabhSingh17/IU-APMP/security/advisories`).
3. Provide a clear description of the vulnerability, including steps to reproduce it and the potential impact.

We will strive to acknowledge your report within 48 hours, and will provide an expected timeline for a fix and a coordinated release. Thank you for helping keep this project safe!
