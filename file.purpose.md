# Project File Purpose Index (`file.purpose.md`)

> Complete index of every tracked file in **IU-APMP** (`v2.4.5`).
> **Total Files Indexed:** `219` | **Last Synced:** `2026-12-22`
> **Format:** `Folder Name > File Name > What it does`
> **Linked Docs:** [memory.md](./memory.md) | [VERSION.md](./VERSION.md) | [Fixes_required.md](./Fixes_required.md)

---

## `(root)`

- `(root)` > `.env.example` > Template documenting required and optional environment variables (DB, session secret, SSL, security flags).
- `(root)` > `.gitignore` > Git ignore rules excluding node_modules, build artifacts, .env, local backups, and OS files.
- `(root)` > `AI_CONTEXT.md` > Detailed architectural context, workflows, schema, RBAC, and guidelines for LLMs/developers.
- `(root)` > `AccDet.txt` > Untracked in v2.4.3 (formerly committed plaintext seeded account credentials; listed in .gitignore).
- `(root)` > `BCA_Project_Topic_Selection_Instructions.txt` > Student-facing text instructions explaining the BCA project topic selection workflow.
- `(root)` > `CODE_OF_CONDUCT.md` > Community standards and contributor conduct policy.
- `(root)` > `CONTRIBUTING.md` > Contribution workflow, branching, code style, testing, and documentation sync guidelines.
- `(root)` > `Fixes_required.md` > Security audit findings, prioritized open bugs, long-term roadmap, and release changelog.
- `(root)` > `Installation_Guide.md` > Beginner-friendly setup and installation walkthrough for Windows, macOS, and Linux.
- `(root)` > `LICENSE` > MIT open-source license terms.
- `(root)` > `README.md` > Primary project overview, features, architecture, setup, scripts, and links to docs.
- `(root)` > `SECURITY.md` > Security policy, supported versions, implemented protections, known gaps, and vulnerability reporting.
- `(root)` > `VERSION.md` > Authoritative version history and release changelog (linked to memory.md).
- `(root)` > `drizzle.config.ts` > Drizzle Kit CLI configuration pointing to shared/schema.ts and DATABASE_URL.
- `(root)` > `drop_sessions.ts` > One-off maintenance script to drop the PostgreSQL session table.
- `(root)` > `file.purpose.md` > Complete file-by-file directory index (Folder > File > Purpose) covering every repository file.
- `(root)` > `memory.md` > Token-saving high-density AI project memory snapshot linked to VERSION.md.
- `(root)` > `package-lock.json` > Locked npm dependency tree for reproducible installs.
- `(root)` > `package.json` > Project metadata, version (2.4.5), npm scripts, and dependency declarations.
- `(root)` > `postcss.config.js` > PostCSS configuration enabling Tailwind CSS and Autoprefixer.
- `(root)` > `start-network.sh` > macOS/Linux LAN launcher (builds and serves in NODE_ENV=production since v2.4.3).
- `(root)` > `start_server.bat` > Windows server bootstrap script checking DB and launching IU-APMP.
- `(root)` > `tailwind.config.ts` > Tailwind CSS configuration with Material You (MD3) color tokens, Roboto font, radii, and easing.
- `(root)` > `tsconfig.json` > TypeScript compiler configuration and path aliases (@/*, @shared/*).
- `(root)` > `vite.config.ts` > Vite bundler config, aliases, React plugin, chunk splitting, and output directory (dist/public).
- `(root)` > `winenv` > Untracked in v2.4.3 (formerly committed Windows env file; listed in .gitignore).
- `(root)` > `yarn.lock` > Legacy Yarn lockfile committed alongside package-lock.json.

## `.agent/workflows`

- `.agent/workflows` > `network-access.md` > Agent workflow notes for exposing the local dev server on a LAN network.
- `.agent/workflows` > `production-network.md` > Agent workflow notes for building and running the app in production on a LAN.

## `.github`

- `.github` > `PULL_REQUEST_TEMPLATE.md` > GitHub pull request checklist template.

## `.github/ISSUE_TEMPLATE`

- `.github/ISSUE_TEMPLATE` > `bug_report.md` > GitHub issue template for structured bug reports.
- `.github/ISSUE_TEMPLATE` > `feature_request.md` > GitHub issue template for feature proposals.

## `.planning`

- `.planning` > `PROJECT.md` > Project vision, validated requirements, constraints, and key architectural decisions.
- `.planning` > `REQUIREMENTS.md` > Active and validated milestone requirements checklist.
- `.planning` > `ROADMAP.md` > Milestone phase roadmap and completion tracker.
- `.planning` > `STATE.md` > Current active milestone state, progress metrics, and recent decisions.
- `.planning` > `config.json` > Planning workflow configuration metadata.
- `.planning` > `state.json` > Machine-readable milestone status JSON synchronized with STATE.md.
- `.planning` > `v2.1.0-MILESTONE-AUDIT.md` > Historical audit report for milestone v2.1.0.

## `.planning/codebase`

- `.planning/codebase` > `ARCHITECTURE.md` > Evidence-backed architectural overview of client, server, and data layers.
- `.planning/codebase` > `CONCERNS.md` > Codebase technical debt and operational concerns snapshot.
- `.planning/codebase` > `CONVENTIONS.md` > Repository naming, formatting, and coding conventions.
- `.planning/codebase` > `INTEGRATIONS.md` > External/internal integration notes (PostgreSQL, WebSockets, ExcelJS, etc.).
- `.planning/codebase` > `STACK.md` > Detailed inventory of runtime, framework, and library stack.
- `.planning/codebase` > `STRUCTURE.md` > Directory layout and module organization guide.
- `.planning/codebase` > `TESTING.md` > Verification script catalog and testing strategy notes.

## `.planning/milestones`

- `.planning/milestones` > `v2.1.0-REQUIREMENTS.md` > Archived requirements for milestone v2.1.0.
- `.planning/milestones` > `v2.1.0-ROADMAP.md` > Archived roadmap for milestone v2.1.0.

## `.planning/milestones/v2.1.0-phases/05-multi-word-search-indexed-search-engine`

- `.planning/milestones/v2.1.0-phases/05-multi-word-search-indexed-search-engine` > `.gitkeep` > Git placeholder keeping phase 05 directory tracked.
- `.planning/milestones/v2.1.0-phases/05-multi-word-search-indexed-search-engine` > `05-01-PLAN.md` > Implementation plan for multi-word search tokenization engine.
- `.planning/milestones/v2.1.0-phases/05-multi-word-search-indexed-search-engine` > `05-02-PLAN.md` > Implementation plan for search indexing rollout and benchmarks.

## `.planning/milestones/v2.1.0-phases/06-ui-ux-administrative-enhancements`

- `.planning/milestones/v2.1.0-phases/06-ui-ux-administrative-enhancements` > `06-01-PLAN.md` > Implementation plan for direct topic creation by Admin/Coordinator.
- `.planning/milestones/v2.1.0-phases/06-ui-ux-administrative-enhancements` > `06-02-PLAN.md` > Implementation plan for sidebar reorganization and UI enhancements.

## `.planning/onboarding`

- `.planning/onboarding` > `SUMMARY.md` > Summary notes documenting Excel bulk onboarding design and verification.

## `.planning/phases/01-backup-restore-and-reporting`

- `.planning/phases/01-backup-restore-and-reporting` > `01-01-PLAN.md` > Plan for A-Z backup archive export implementation.
- `.planning/phases/01-backup-restore-and-reporting` > `01-02-PLAN.md` > Plan for topological restore engine and sequence synchronization.
- `.planning/phases/01-backup-restore-and-reporting` > `01-03-PLAN.md` > Plan for official multi-sheet university Excel report generator.
- `.planning/phases/01-backup-restore-and-reporting` > `01-04-PLAN.md` > Plan for System Management console upgrades and streaming telemetry.

## `Setup_Assistant`

- `Setup_Assistant` > `HOW_TO_RUN.txt` > Plain-text quick-start instructions for running Setup Assistant scripts.
- `Setup_Assistant` > `INSTALL_WINDOWS.bat` > Windows batch launcher invoking install_windows.ps1.
- `Setup_Assistant` > `install_mac_linux.sh` > Automated macOS/Linux environment, DB, and dependency installer.
- `Setup_Assistant` > `install_windows.ps1` > Automated Windows PowerShell environment, DB, and dependency installer.

## `client`

- `client` > `index.html` > SPA HTML entry point loading Roboto Google Fonts and mounting /src/main.tsx.

## `client/public`

- `client/public` > `Department_Logo.png` > Official Department of Computer Application logo shown on the login page.
- `client/public` > `profile-pic.png` > Static profile image asset used in the creator info page.
- `client/public` > `profile.jpg` > Static secondary profile photo asset used in the creator info page.

## `client/src`

- `client/src` > `App.tsx` > Root React app wiring providers, lazy wouter routes, RBAC ProtectedRoutes, and global onboarding modals.
- `client/src` > `index.css` > Global Tailwind entry defining Material You (MD3) light/dark RGB tokens, HSL vars, animations, and reduced-motion rules.
- `client/src` > `main.tsx` > React DOM root mount point rendering <App />.
- `client/src` > `types.ts` > Shared frontend-only TypeScript helper types.

## `client/src/components`

- `client/src/components` > `ErrorBoundary.tsx` > React error boundary catching runtime crashes and displaying fallback UI.
- `client/src/components` > `create-team-dialog.tsx` > Dialog allowing students or staff to create a new project team with optional supervisor.
- `client/src/components` > `github-badge.tsx` > Reusable Material You pill badge exporting hardened `getSafeGithubUrl()` (`https:` + `github.com`/`www.github.com` only).
- `client/src/components` > `manage-members-dialog.tsx` > Admin/Coordinator dialog to add or remove student members inside a team.
- `client/src/components` > `student-select.tsx` > Searchable student picker using pill SearchBar for enrollment/name lookup.
- `client/src/components` > `theme-provider.tsx` > Context managing light/dark/system theme class on documentElement and localStorage.
- `client/src/components` > `theme-toggle.tsx` > Header dropdown pill icon button toggling light, dark, and system themes.

## `client/src/components/admin`

- `client/src/components/admin` > `bulk-onboarding-modal.tsx` > Excel drag-and-drop modal for bulk student onboarding with live SSE progress streaming.
- `client/src/components/admin` > `supervisor-bulk-onboarding-modal.tsx` > Excel modal for bulk faculty supervisor provisioning with EmpID credentials.
- `client/src/components/admin` > `supervisor-conflict-modal.tsx` > Dual-action modal resolving supervisor/topic conflicts (Option 1 clone PUGID vs Option 2 migrate).
- `client/src/components/admin` > `topic-bulk-onboarding-modal.tsx` > Excel modal for bulk topic import, faculty verification, failure report, and PUGID creation.

## `client/src/components/auth`

- `client/src/components/auth` > `force-password-reset-modal.tsx` > Non-dismissible modal forcing users with forcePasswordReset to set a new password on first login.
- `client/src/components/auth` > `github-profile-modal.tsx` > Post-login modal prompting students without GitHub metadata to link their profile.

## `client/src/components/dashboard`

- `client/src/components/dashboard` > `activity-item.tsx` > Single activity feed row with MD3 tonal icon chip, message, and timestamp.
- `client/src/components/dashboard` > `progress-3d.tsx` > Lightweight SVG progress-ring grid visualizing completion across project phases.
- `client/src/components/dashboard` > `progress-bar.tsx` > Compact reusable labeled progress bar component.
- `client/src/components/dashboard` > `stats-card.tsx` > Material You KPI metric card with tonal icon container, hover scale, and ambient glow.

## `client/src/components/layout`

- `client/src/components/layout` > `auth-splash.tsx` > Animated Framer Motion welcome/logout splash overlay.
- `client/src/components/layout` > `context-pill.tsx` > Floating header pill displaying live React Query sync status and toast alerts.
- `client/src/components/layout` > `header.tsx` > Sticky frosted MD3 header with mobile drawer button, page title, ContextPill, course filter, theme toggle, and notifications.
- `client/src/components/layout` > `main-layout.tsx` > Core authenticated shell with organic blur-3xl backdrop, responsive Sidebar, Header, and animated route outlet.
- `client/src/components/layout` > `sidebar.tsx` > Role-aware navigation drawer with MD3 pill nav links, active indicator, user card, and logout button.

## `client/src/components/notifications`

- `client/src/components/notifications` > `notification-dropdown.tsx` > Header bell icon dropdown listing recent notifications with mark-as-read action.

## `client/src/components/projects`

- `client/src/components/projects` > `project-table.tsx` > MD3 tonal table displaying projects, student GitHub badges, supervisors, progress bars, and actions.
- `client/src/components/projects` > `topic-card.tsx` > Expandable Material You topic card with PUGID/course/tech badges and role-specific action buttons.

## `client/src/components/ui`

- `client/src/components/ui` > `accordion.tsx` > Radix UI collapsible accordion primitive.
- `client/src/components/ui` > `alert-dialog.tsx` > MD3 rounded-[28px] confirmation AlertDialog modal primitive with backdrop blur.
- `client/src/components/ui` > `alert.tsx` > MD3 tonal Alert banner primitive (default and error-container destructive variants).
- `client/src/components/ui` > `aspect-ratio.tsx` > Radix UI aspect-ratio layout helper.
- `client/src/components/ui` > `avatar.tsx` > MD3 circular Avatar with tonal primary-container fallback.
- `client/src/components/ui` > `badge.tsx` > MD3 pill Badge primitive (default, secondary, accent, teal, destructive, outline).
- `client/src/components/ui` > `breadcrumb.tsx` > Breadcrumb navigation trail primitive.
- `client/src/components/ui` > `button.tsx` > MD3 pill Button primitive with opacity state layers, active:scale-95, and square-rounded fab variant.
- `client/src/components/ui` > `calendar.tsx` > Date picker calendar wrapper around react-day-picker.
- `client/src/components/ui` > `card.tsx` > MD3 rounded-3xl tonal Card container with shadow-sm to shadow-md hover elevation.
- `client/src/components/ui` > `carousel.tsx` > Embla-powered horizontal Carousel primitive.
- `client/src/components/ui` > `chart.tsx` > Recharts wrapper/tooltip/legend helper with CSS identifier validation and `sanitizeCssColor()` hardening in `ChartStyle`.
- `client/src/components/ui` > `checkbox.tsx` > MD3 styled Checkbox with rounded-5px outline and primary checked state.
- `client/src/components/ui` > `collapsible.tsx` > Radix UI Collapsible primitive.
- `client/src/components/ui` > `command.tsx` > cmdk command palette primitive with MD3 pill-shaped CommandInput.
- `client/src/components/ui` > `context-menu.tsx` > Radix UI right-click ContextMenu primitive.
- `client/src/components/ui` > `dialog.tsx` > MD3 rounded-[28px] scrollable Dialog modal (max-h-[90dvh]) with backdrop blur.
- `client/src/components/ui` > `drawer.tsx` > vaul-based mobile Drawer primitive.
- `client/src/components/ui` > `dropdown-menu.tsx` > MD3 rounded-2xl DropdownMenu primitive with secondary-container focus highlight.
- `client/src/components/ui` > `form.tsx` > react-hook-form context wrappers (FormField, FormItem, FormLabel, FormMessage).
- `client/src/components/ui` > `hover-card.tsx` > Radix UI HoverCard preview primitive.
- `client/src/components/ui` > `input-otp.tsx` > input-otp segmented verification code input primitive.
- `client/src/components/ui` > `input.tsx` > MD3 pill-shaped (rounded-full h-12) tonal text Input primitive.
- `client/src/components/ui` > `label.tsx` > Accessible Radix Label primitive.
- `client/src/components/ui` > `menubar.tsx` > Radix UI Menubar primitive.
- `client/src/components/ui` > `modal.tsx` > Simplified Dialog wrapper modal styled with MD3 rounded-[28px] container.
- `client/src/components/ui` > `navigation-menu.tsx` > Radix UI NavigationMenu primitive.
- `client/src/components/ui` > `pagination.tsx` > Reusable pagination controls primitive.
- `client/src/components/ui` > `popover.tsx` > MD3 rounded-3xl tonal Popover primitive.
- `client/src/components/ui` > `progress.tsx` > MD3 pill-track Progress bar with smooth ease-md indicator.
- `client/src/components/ui` > `radio-group.tsx` > Radix UI RadioGroup primitive.
- `client/src/components/ui` > `resizable.tsx` > react-resizable-panels split pane primitive.
- `client/src/components/ui` > `scroll-area.tsx` > Radix UI custom ScrollArea primitive.
- `client/src/components/ui` > `search-bar.tsx` > Reusable MD3 pill-shaped SearchBar with centered Search icon, clear button, and default/sm sizes.
- `client/src/components/ui` > `select.tsx` > MD3 pill SelectTrigger and rounded-2xl tonal SelectContent dropdown primitive.
- `client/src/components/ui` > `separator.tsx` > Subtle MD3 outline-variant horizontal/vertical Separator divider.
- `client/src/components/ui` > `sheet.tsx` > MD3 rounded-[28px] slide-over Sheet side drawer primitive.
- `client/src/components/ui` > `sidebar.tsx` > Generic shadcn collapsible sidebar layout primitive library.
- `client/src/components/ui` > `skeleton.tsx` > MD3 rounded-2xl pulsing Skeleton loading placeholder.
- `client/src/components/ui` > `slider.tsx` > Radix UI range Slider primitive.
- `client/src/components/ui` > `switch.tsx` > MD3 tonal Switch toggle primitive.
- `client/src/components/ui` > `table.tsx` > MD3 Table primitives with clean outline-variant dividers and subtle primary/5 hover state.
- `client/src/components/ui` > `tabs.tsx` > MD3 pill TabsList and secondary-container active TabsTrigger primitive.
- `client/src/components/ui` > `textarea.tsx` > MD3 rounded-3xl tonal multi-line Textarea primitive.
- `client/src/components/ui` > `toast.tsx` > MD3 rounded-3xl Toast notification primitives.
- `client/src/components/ui` > `toaster.tsx` > ToastProvider viewport renderer consuming useToast().
- `client/src/components/ui` > `toggle-group.tsx` > Radix UI ToggleGroup primitive.
- `client/src/components/ui` > `toggle.tsx` > Radix UI Toggle button primitive.
- `client/src/components/ui` > `tooltip.tsx` > MD3 inverse-surface Tooltip primitive.

## `client/src/hooks`

- `client/src/hooks` > `course-filter-context.tsx` > React context storing global BCA/MCA/all course filter for staff roles.
- `client/src/hooks` > `use-auth.tsx` > Auth context and TanStack Query mutations for login, register, logout, and session user.
- `client/src/hooks` > `use-mobile.tsx` > Viewport media-query hook detecting mobile screen widths.
- `client/src/hooks` > `use-notifications.tsx` > WebSocket hook subscribing to /ws notifications, showing toasts, and invalidating query cache.
- `client/src/hooks` > `use-toast.ts` > Global toast notification state reducer and hook feeding ContextPill/Toaster.

## `client/src/lib`

- `client/src/lib` > `protected-route.tsx` > Route guard enforcing authentication and allowedRoles before rendering lazy pages.
- `client/src/lib` > `queryClient.ts` > Configured TanStack QueryClient and fetch wrapper (apiRequest, getQueryFn) with credentials.
- `client/src/lib` > `search-index.ts` > Whitespace-tokenized multi-word search utility and in-memory filtering engine.
- `client/src/lib` > `utils.ts` > Shared utility helpers including Tailwind class merging function cn().

## `client/src/pages`

- `client/src/pages` > `approve-topics.tsx` > Coordinator/Admin queue to review, approve, reject, revert, bulk-delete, and directly author topics.
- `client/src/pages` > `auth-page.tsx` > Login/registration page with department logo, registration-closed overlay, pill inputs, and password toggle.
- `client/src/pages` > `creator-info.tsx` > Standalone custom dark-mode animated developer/creator bio page (/about).
- `client/src/pages` > `dashboard.tsx` > Role-tailored live-polling (30s) dashboard for Admin, Coordinator, Supervisor, and Student with MD3 hero and conflict banners.
- `client/src/pages` > `git-repositories.tsx` > Admin/Coordinator read-only Git Repositories console displaying linked GitHub profiles/repos for students and faculty with KPIs, search, filters, and safe CSV export.
- `client/src/pages` > `manage-project.tsx` > Admin/Coordinator project allocation hub (Pending/Assigned tabs, supervisor reassignment, topic picker, team deletion).
- `client/src/pages` > `not-found.tsx` > Material You 404 fallback page with link back to Dashboard.
- `client/src/pages` > `notifications.tsx` > Full-page notification inbox with pill search, read/unread filter, mark-all-read, and clear actions.
- `client/src/pages` > `projects.tsx` > Role-aware projects page (Supervisor picked-first My Topics & Teams, Student project workspace, Admin/Coordinator catalog).
- `client/src/pages` > `settings.tsx` > Account Settings page with icon tabs for Profile, GitHub Profile, Password (w/ eye toggles), Notifications, and Appearance.
- `client/src/pages` > `student-groups.tsx` > Student team portal displaying team roster, GitHub badges, assigned mentor, invites, and team creation.
- `client/src/pages` > `student-topics.tsx` > Course-isolated student topic browser with multi-word search, tech chips, and irreversible confirmation dialog.
- `client/src/pages` > `supervisor-evaluations.tsx` > Supervisor console to search mentored projects, inspect GitHub links, and submit scores/feedback.
- `client/src/pages` > `supervisor-management.tsx` > Admin/Coordinator faculty governance portal with cards/table toggle, workload caps, topic review, and direct allotment.
- `client/src/pages` > `system-management.tsx` > Admin-only 2×2 console for A-Z .zip backup export, 8-sheet .xlsx report, streaming topological restore, and DB reset.
- `client/src/pages` > `team-management.tsx` > Admin/Coordinator centralized team management portal (5 tabs, edits, roster management, safe dissolution).
- `client/src/pages` > `topics.tsx` > Supervisor page to propose, edit, delete topics and review MCA student topic suggestions.
- `client/src/pages` > `track-progress.tsx` > Coordinator/Admin progress monitoring page with project search, report modal, and formula-safe ExcelJS export.
- `client/src/pages` > `user-management.tsx` > Admin/Coordinator user directory with role tabs, conflict tab/resolution, bulk onboarding, scrollable modals, and password resets.

## `scripts`

- `scripts` > `backup_schema.ts` > CLI `pg_dump` wrapper using `execFile(..., { shell: false })`, `PGPASSWORD` env, path containment, and `0o700`/`0o600` permissions.
- `scripts` > `delete_admin.ts` > Utility script to remove the default admin record from the database.
- `scripts` > `e2e_verify.ts` > End-to-end integration test suite covering API workflows.
- `scripts` > `ensure_db.ts` > Production-safe bootstrap running drizzle-kit push and ensuring default admin exists.
- `scripts` > `restore_schema.ts` > CLI `psql` restore wrapper using `execFile(..., { shell: false })`, `PGPASSWORD` env, and path/symlink containment inside `database/backups`.
- `scripts` > `seed_demo_selected_project.ts` > Seed helper assigning a demo selected project for local testing.
- `scripts` > `seed_test_data.ts` > Seed script populating test accounts, teams, and topics (credential file output opt-in via `WRITE_SEED_CREDENTIALS_FILE=true`, `0o600`).
- `scripts` > `setup_db.ts` > Full destructive database setup script pushing schema and seeding defaults.
- `scripts` > `test_student_topics.ts` > Manual/test script checking student topic listing endpoints.
- `scripts` > `update_student_mobiles_from_excel.ts` > CLI/env-driven student mobile backfill utility (`STUDENT_MOBILES_EXCEL` / `STUDENT_MOBILES_EXCEPTIONS`; zero hardcoded PII).
- `scripts` > `verify_admin_coordinator_projects.ts` > Verification script for Admin/Coordinator project listing views.
- `scripts` > `verify_backup_and_excel_export.ts` > Automated verification suite for ZIP backup/restore and 8-sheet university Excel export.
- `scripts` > `verify_bulk_topic_onboarding.ts` > Verification suite for bulk topic upload and sequential PUGID generation.
- `scripts` > `verify_onboarding_and_access_control.ts` > Verification suite for bulk student onboarding and RBAC isolation.
- `scripts` > `verify_password_reset_and_login.ts` > Verification suite for password resets, scrypt hashing, and first-login reset interceptor.
- `scripts` > `verify_phase_6_enhancements.ts` > Verification suite for direct topic creation and Phase 6 UI enhancements.
- `scripts` > `verify_priority_bug_fixes.ts` > Verification suite covering resolved priority bug fixes.
- `scripts` > `verify_search_indexing.ts` > Unit and benchmark verification suite for multi-word search tokenization.
- `scripts` > `verify_supervisor_conflict_and_pugid_fix.ts` > Verification suite for dual-action supervisor conflict resolution and advisory PUGID locking.
- `scripts` > `verify_supervisor_onboarding_and_rbac.ts` > Verification suite for supervisor bulk onboarding and RBAC rules.
- `scripts` > `verify_team_management_and_supervisor_fix.ts` > Verification suite for team management endpoints and supervisor reassignment.
- `scripts` > `verify_topic_selection_and_routing.ts` > Verification suite for topic selection transactions and role notification routing.
- `scripts` > `verify_user_project_status.ts` > Verification suite for live student project status badges and supervisor counts.

## `server`

- `server` > `auth.ts` > Passport LocalStrategy, scrypt hashing, authLimiter, session cookie flags, forcePasswordReset interceptor, and /api auth endpoints.
- `server` > `db-storage-pagination.txt` > Reference text snippet with pagination query notes for DBStorage.
- `server` > `db-storage.ts` > Primary DBStorage data-access layer (~5,000 lines) for CRUD, transactions, conflict resolution, backups/restore, and Excel reporting.
- `server` > `db.ts` > PostgreSQL pool and Drizzle ORM initializer using unified DATABASE_URL/DB_* config and idempotent startup migrations.
- `server` > `index.ts` > Express server entry point (Helmet, body parsers, request logger, auth, routes, WS, Vite/static serving on 0.0.0.0).
- `server` > `vite.ts` > Vite dev middleware integration, static production asset server, and server logger helper.
- `server` > `websocket.ts` > Session-authenticated WebSocket server (/ws) with Origin host verification, user-status checks, and notifyUser broadcast.

## `server/config`

- `server/config` > `database.js` > Sequelize-style/Node DB config with verified production TLS (rejectUnauthorized: true + optional DB_SSL_CA).

## `server/migrations`

- `server/migrations` > `0001_add_timestamp_columns.sql` > Historical SQL migration adding created_at/updated_at timestamp columns.
- `server/migrations` > `0001_fix_column_names.sql` > Historical SQL migration aligning snake_case column names.

## `server/routes`

- `server/routes` > `admin.ts` > Admin/Coordinator routes for user CRUD, password resets, conflict resolution, bulk onboarding, backups, imports, and Excel exports.
- `server/routes` > `auth.ts` > Legacy /auth/login and /auth/logout endpoints kept for dev/test scripts.
- `server/routes` > `groups.ts` > Team creation, invite accept/reject, member management, supervisor/topic reassignment, conflict checks, and safe dissolution routes.
- `server/routes` > `index.ts` > Central router registrar mounting all modular API route files.
- `server/routes` > `notifications.ts` > User-scoped persistent notification inbox endpoints (list, read, read-all, clear).
- `server/routes` > `projects.ts` > Student topic selection, scoped project listing, assessments, progress updates, and project report routes.
- `server/routes` > `stats.ts` > Role-tailored /api/stats dashboard metrics, department stats, and scoped /api/activities endpoints.
- `server/routes` > `topics.ts` > Topic CRUD, course-isolated approved listing, MCA student suggestions, endorsements, direct creation, and approvals.
- `server/routes` > `users.ts` > Profile endpoints, notification preferences, safe supervisor directory, and student listing route.
- `server/routes` > `utils.ts` > Shared route helpers: isAuthenticatedRequest, parsePositiveIntParam, and sanitizeUser/Topic/Project projections.

## `server/services`

- `server/services` > `onboarding-parser.ts` > ExcelJS parser and demo template generator for bulk student onboarding (capped 10 sheets / 10,000 rows).
- `server/services` > `supervisor-onboarding-parser.ts` > Excel/XLS parser and demo template generator for bulk faculty supervisor onboarding.
- `server/services` > `topic-onboarding-parser.ts` > Excel/XLS parser and demo template generator for bulk topic onboarding with faculty matching.

## `shared`

- `shared` > `schema.ts` > Single source of truth for Drizzle schema, UserRole enum, Zod validation schemas, GitHub normalizers, and TS types.
