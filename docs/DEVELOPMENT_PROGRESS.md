# ZeniTEK — Development Progress

| | |
|---|---|
| Last updated | 2026-11-17 |
| Current stage | **Step 1 complete (audit and design).** Waiting for approval. No backend code has been changed and no migration has been run. |
| Documents | [PROJECT_AUDIT.md](PROJECT_AUDIT.md) · [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md) · [DATABASE_DESIGN.md](DATABASE_DESIGN.md) · [API_IMPLEMENTATION_PLAN.md](API_IMPLEMENTATION_PLAN.md) |

---

## 1. Status

| Phase | Name | Status |
|---|---|---|
| 0 | Approval, backup, read-only inventory | ⏳ Waiting for approval |
| 1 | Foundation (skeleton, config, security middleware, tests) | Not started |
| 2 | Data layer and migrations (staging only) | Not started |
| 3 | Authentication, sessions, RBAC, super admin CLI | Not started |
| 4 | Port existing modules + legacy adapters (parity) | Not started |
| 5 | Frontend auth integration + fixes to existing screens | Not started |
| 6 | Super Admin portal | Not started |
| 7 | Client Admin extensions | Not started |
| 8 | Projects and tasks (with the developer Kanban) | Not started |
| 9 | Notifications, realtime, email, files | Not started |
| 10 | Hardening and the full security test suite | Not started |
| 11 | Deployment and production migration | Not started |

---

## 2. Decisions needed before Phase 1

| # | Decision | Recommendation | Why it matters |
|---|---|---|---|
| D1 | **Where will the backend run, and on which domain?** | A long-running Node host (Render, Railway, a VPS or Azure App Service) at `api.zenitek.in`, **or** `/api` proxied from the website's own domain | Secure refresh cookies need a same-site API. Socket.IO and the background jobs need a long-running process (not serverless) |
| D2 | **File storage** | Cloudinary (already integrated, but credentials are not set) for public images; private storage for bug screenshots and attachments (Cloudinary authenticated assets or S3) | Product and gallery uploads fail today without credentials. Private files need authorised download |
| D3 | **Email provider** (SMTP) | Any SMTP provider: Brevo, SES, Zoho or Gmail Workspace | Needed for invitations, password reset, verification and notifications. Lead emails are not delivered today |
| D4 | **Projects and tasks module** | Build it as **new** screens (Phase 8). It does not exist in the UI today | It is the largest piece of new work. Confirm it is wanted for ZeniTEK, or postpone it |
| D5 | **One organization or several?** | Build the multi-tenant backend, but run with one organization (**ZeniTEK**) now. The public site stays tied to it | Decides whether onboarding other client organizations (and public-site routing per domain) is needed soon |
| D6 | **Existing accounts** | Migrate the six env accounts with their current usernames and passwords (hashed), forced password change at first sign-in, then add email addresses | Keeps everyone working on day one. The alternative is fresh invite emails (needs D3 first) |
| D7 | **Backup ownership** | You (or the Atlas owner) take an Atlas snapshot, and allow a staging copy for migration rehearsal | No migration runs without a verified backup |
| D8 | **Remove `/api/seed`** (deletes all projects and reviews) | Remove it; replace it with a development-only command-line seed | Destructive endpoint (S4) |
| D9 | **Product sections on the public site** | Either wire them into the public pages, or correct the admin text that says they appear there | Today publishing a section has no visible effect (F1) |
| D10 | **Optional content clean-up** (migration 010) | Approve after seeing the dry-run diff | Removes the Rick Astley video URLs and the subsidy wording stored in database content |
| D11 | **Password hashing** | bcryptjs cost 12 (already a dependency, pure JavaScript) | Argon2id is stronger, but needs a native module on the server |
| D12 | **Public form spam protection** | Rate limit + honeypot now; add Cloudflare Turnstile if spam appears | A captcha adds a third-party script and a little friction |

---

## 3. Phased implementation plan

Each phase ends with: tests passing (`npm test`), lint clean, this file updated, and a short report to you. Phases 2 and 11 touch data, so each of their migration runs needs explicit approval.

### Phase 0 — Approval and safety (no code changes)
- Agree on decisions D1–D12.
- An Atlas snapshot of production, and a restored staging copy.
- `scripts/db-inventory.js` (read-only) run against **staging**. Report counts, duplicates, orphaned usernames, placeholder content and indexes.
- **Exit:** inventory report reviewed; backup verified.

### Phase 1 — Foundation
- `backend/src` skeleton (§2.1 of the architecture). `app.js` / `server.js` split. `config/env.js` with Zod-validated environment variables.
- pino logging with redaction; request id; Helmet; strict CORS; `trust proxy`; body limits; Mongo-backed rate limiter; `sanitizeFilter`; `AppError` + error handler; `/health`, `/ready`.
- Vitest + Supertest + mongodb-memory-server. A test guard refuses any non-local MongoDB URI.
- ESLint for the backend; `npm audit` in CI. `uploads/` added to `.gitignore`.
- **Exit:** the new app boots next to the old one (old `server.js` untouched); foundation tests green.

### Phase 2 — Data layer and migrations (staging only)
- Models (DATABASE_DESIGN.md §2–6) with the tenant, soft-delete and toJSON plugins; constants as the single source of enums.
- Migration runner with `--dry-run`; migrations 001–009 (010 only if approved).
- Rehearse on staging: dry run → apply → tests → rollback test → apply again.
- **Exit:** staging migrated; old and new code both read staging correctly.

### Phase 3 — Authentication, sessions and RBAC
- User, Session, Role, Permission, OneTimeToken and Invitation services.
- Login, refresh rotation, reuse detection, logout, logout-all, forgot / reset, verify, change password, accept invite, sessions, login history.
- Per-portal refresh cookies.
- `authenticate`, `tenantContext`, `authorize` middleware.
- `scripts/create-super-admin.js`.
- Legacy `/api/auth/login` adapter.
- Tests: every auth flow, lockout, rotation, reuse, and the permission matrix scaffold.
- **Exit:** all auth tests green; existing portals can log in through the legacy adapter on staging.

### Phase 4 — Port existing modules (parity)
- Services and v1 routes for: leads, installations, reviews, products, gallery, sections, analytics overview, bugs (+ comments).
- A legacy adapter for every existing endpoint (API_IMPLEMENTATION_PLAN.md §1).
- Remove the memory fallbacks. Remove `/api/seed` (after D8). Upload hardening.
- Parity tests: the old endpoint's response shape equals the legacy adapter's response shape, for every endpoint.
- **Exit:** the frontend works unchanged against the new backend on staging; security fixes S1–S2, S4–S6, S9, S11–S17 verified.

### Phase 5 — Frontend integration (existing screens)
- `apiClient` (memory token, silent refresh) and `useRoleSession` reimplemented with the same interface; public bug button via cookie refresh.
- Forgot-password and change-password screens.
- Existing-screen fixes F2–F12; quick form without personal data in the URL (S20).
- Leads: server pagination, status and notes. Bugs: comments, severity filter, pagination.
- Six-language strings for every new label (new text needs native-speaker review).
- **Exit:** the end-to-end Playwright suite (from the QA audit, extended to the portals) passes; responsive checks pass.

### Phase 6 — Super Admin portal
- `/admin/platform`: organizations, client admin invites, users, roles, settings, audit logs, analytics. Fourth card on the sign-in chooser.
- **Exit:** cross-organization tests; every platform action audited.

### Phase 7 — Client Admin extensions
- Users (developers and testers), installations manager, announcements, reports and analytics, organization audit log, organization settings, profile and sessions.
- **Exit:** permission-matrix tests for `client_admin`.

### Phase 8 — Projects and tasks (if D4 is approved)
- Work projects, members, milestones, documents; tasks, subtasks, comments, attachments; Kanban board; submission → approve or reject workflow; activity history.
- Developer dashboard and screens.
- **Exit:** developer-isolation tests (assigned-only), workflow tests.

### Phase 9 — Notifications, realtime, email, files
- Notification service; Socket.IO (handshake auth, rooms); email outbox and templates.
- Deadline and overdue jobs; private file storage with authorised download; screenshot migration 009 run on the server that holds the files.
- **Exit:** notification tests (including no cross-organization delivery); upload abuse tests.

### Phase 10 — Hardening
- Full tenant-isolation suite (every endpoint called with another organization's ids → 404).
- Permission matrix (every role × every endpoint).
- Injection, upload, rate-limit and header tests. Complete OpenAPI. Load sanity test. Dependency audit.
- **Exit:** all suites green; no open High findings.

### Phase 11 — Deployment
- `.env.example` complete; production configuration; host set up (D1); Atlas backups confirmed.
- Production migration (with approval) → cutover (start script) → smoke test → monitor.
- Rollback plan rehearsed. Remove legacy env accounts and adapters later, in an approved clean-up release.
- Runbook: deploy, roll back, restore a backup, create a super admin, rotate secrets.

---

## 4. Testing plan (from the brief, Module 13)

| Test area | Suite | Phase |
|---|---|---|
| Login, logout, refresh rotation, reuse detection, lockout | `tests/integration/auth.*` | 3 |
| Password reset and email verification (fake mail driver) | `tests/integration/auth-recovery.*` | 3 |
| Role permissions (matrix) | `tests/security/permission-matrix.*` | 3 → 10 |
| Tenant isolation (cross-organization ids) | `tests/security/tenant-isolation.*` | 4 → 10 |
| Unauthorised access (no or expired token, wrong portal) | `tests/security/unauthorized.*` | 3 |
| Legacy parity (old vs new response shapes) | `tests/integration/legacy-parity.*` | 4 |
| Leads, CMS, reviews, installations, bugs | `tests/integration/*` | 4 |
| Project creation and assignment; task creation, submission, approval | `tests/integration/projects.*`, `tasks.*` | 8 |
| File upload and download (signature, size, permissions) | `tests/security/uploads.*` | 4, 9 |
| Notifications and socket rooms | `tests/integration/notifications.*` | 9 |
| API validation (every Zod schema: good and bad cases) | `tests/unit/validators.*` | 1 → |
| Frontend end-to-end (public site + portals, 11 widths) | Playwright (scratch scripts → `frontend/tests` if approved) | 5 → |

All tests run against **mongodb-memory-server**, never Atlas.

---

## 5. Log

| Date | Entry |
|---|---|
| 2026-11-12 | Frontend QA audit completed (separate report): forms, accessibility, SEO, performance and translations. |
| 2026-11-17 | Step 1 audit. Read-only inventory of the backend (server, 10 route files, 7 models, auth, uploads, seed) and the portals (Client Admin, Developer, Tester, the bug drawer). Key claims re-verified in source. The five design documents were written. No code or data was changed. Waiting for decisions D1–D12 and approval to start Phase 0. |
