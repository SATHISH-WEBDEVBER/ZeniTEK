# ZeniTEK — System Architecture

| | |
|---|---|
| Date | 2026-11-17 |
| Status | **Proposal awaiting approval.** Nothing here has been built yet. |
| Inputs | [PROJECT_AUDIT.md](PROJECT_AUDIT.md) |

Contents:
1. Existing vs proposed architecture
2. Target backend architecture
3. Multi-tenancy design
4. Authentication and session design
5. Roles and permissions (RBAC) — the permission matrix
6. Files, notifications, realtime, email, jobs
7. Security remediation plan
8. Deployment topology

---

## 1. Existing vs proposed architecture

| Concern | Existing | Proposed |
|---|---|---|
| Code layout | `server.js` + 10 route files that mix routing, validation, data access and responses | `src/` with config, models, controllers, services, routes, middleware, validators, utils, jobs, sockets, docs; plus `tests/` and `scripts/` |
| Entry | One file creates the app, connects to the DB and listens; the DB connect is not awaited | `app.js` (pure Express app, testable) and `server.js` (HTTP + Socket.IO, awaits the DB, graceful shutdown) |
| API surface | `/api/*`, unversioned, inconsistent response shapes | `/api/v1/*` with one response format. **`/api/*` stays** as legacy adapters with the old response shapes, until the frontend is moved over |
| Users | 6 accounts in env vars, plain-text passwords | `users` collection; bcrypt/Argon2 hashes; invitations; activation; email verification |
| Roles | `client`, `developer`, `tester`, hardcoded checks | `super_admin`, `client_admin`, `developer`, `tester` as **data** (Role + Permission), checked by permission middleware |
| Tenancy | None (single tenant implied) | `organizations` collection; `organizationId` on every tenant record; enforced in middleware **and** a Mongoose plugin |
| Tokens | 8-hour JWT in `sessionStorage`, no refresh, no logout | 15-minute access JWT held in memory; rotating refresh token in an httpOnly cookie, stored hashed in `sessions`; reuse detection; logout and revoke |
| Validation | express-validator on some routes, manual checks elsewhere, none on several updates | Zod schemas for every body, query and params; unknown keys stripped; Mongoose `sanitizeFilter` |
| Errors | Mixed: inline 500s with internal messages, and a global handler | `AppError` + one error handler; safe messages; request id in every error |
| DB failure | Silent in-memory "fallback" that accepts writes | **Removed.** Writes fail with 503; reads fail loudly. The public site already has its own bundled fallbacks |
| Files | Local disk for bugs and sections, Cloudinary for products and gallery (not configured), all public | `StorageService` with drivers (Cloudinary or S3 for public images, private storage for bug screenshots and attachments); signature check; authorised download |
| Security middleware | None (no Helmet), login-only rate limit in memory | Helmet, strict CORS, `trust proxy`, global and per-route rate limits (Mongo-backed store), size limits, sanitisation, audit log |
| Realtime | None | Socket.IO with JWT handshake; rooms per user, organization and project |
| Email | nodemailer with mock credentials | `MailService` (SMTP), templates, queue-and-retry job; console driver only in development |
| Jobs | One hourly `setInterval` (overdue flags) | Scheduler with a Mongo lock: overdue bugs, deadline reminders, session clean-up, email retries |
| Docs | Hand-written `API.md` (partly out of date) | OpenAPI generated from the Zod schemas; Swagger UI at `/api/docs` (authenticated in production) |
| Tests | None | Vitest + Supertest + mongodb-memory-server (never the real DB); tenant-isolation and permission-matrix suites |
| Logging | `console.*`, including personal data | pino (JSON), request ids, redaction of secrets, tokens, passwords and phone numbers |

### Migration approach: strangler, not big bang

```
            ┌──────────────── existing frontend (unchanged UI) ────────────────┐
            │ public site · Client Admin CMS · Developer portal · Tester portal │
            └───────────────┬───────────────────────────────┬──────────────────┘
                            │ /api/* (today's calls)        │ /api/v1/* (as screens move over)
                ┌───────────▼───────────┐       ┌───────────▼───────────┐
                │ legacy adapters        │──────▶│ v1 controllers        │
                │ (old URLs + old JSON)  │       │ → services → models   │
                └───────────────────────┘       └───────────┬───────────┘
                                                             │
                                                  MongoDB (same collections)
```

- The new backend is built in `backend/src/` **next to** the current files.
- Each existing endpoint gets a legacy adapter that calls the new service and returns the old response shape. Parity tests prove the adapter matches.
- The switch happens when the parity tests pass (changing the start script to `src/server.js`).
- The old route files are removed only after cutover, in a separate, approved step.

---

## 2. Target backend architecture

### 2.1 Folder layout

```
backend/
├── src/
│   ├── app.js                 Express app factory (no listen) — used by server and tests
│   ├── server.js              HTTP server, Socket.IO, DB connect, scheduler, graceful shutdown
│   ├── config/                env.js (Zod-validated env), db.js, cors.js, logger.js, storage.js, mail.js, security.js
│   ├── constants/             roles.js, permissions.js, enums.js (bug, lead, product, gallery…) — single source of truth
│   ├── models/                one file per model + plugins/ (tenant, softDelete, toJSON, audit)
│   ├── validators/            Zod schemas per module (body / query / params)
│   ├── middleware/            requestId, authenticate, authorize (permissions), tenantContext, validate,
│   │                          rateLimit, upload, errorHandler, notFound
│   ├── services/              business logic — auth, token, user, org, role, lead, cms, review, installation,
│   │                          bug, report, project, task, notification, announcement, file, storage, mail,
│   │                          audit, analytics, settings
│   ├── controllers/           thin HTTP layer: parse → service → respond
│   ├── routes/
│   │   ├── v1/                versioned routes, one file per module
│   │   └── legacy/            /api/* adapters returning the old response shapes
│   ├── sockets/               index.js (auth handshake, rooms), emitter.js (used by services)
│   ├── jobs/                  scheduler.js (+ Mongo lock), overdueBugs, deadlineReminders, sessionCleanup, emailRetry
│   ├── docs/                  OpenAPI registry built from the Zod schemas
│   └── utils/                 AppError, asyncHandler, pagination, queryBuilder, crypto, escapeRegex, respond
├── scripts/
│   ├── migrate.js             runs migrations/ in order; --dry-run; records them in the `migrations` collection
│   ├── migrations/            001-default-organization.js … (see DATABASE_DESIGN.md)
│   ├── create-super-admin.js  interactive or from env; never over HTTP
│   ├── db-inventory.js        read-only counts and duplicate checks (run before migrating)
│   └── seed-dev.js            development/staging only; refuses to run against production
├── tests/                     unit/, integration/, security/ (tenant isolation, permission matrix), fixtures/
├── .env.example               every variable, with comments; no values
└── package.json               scripts: dev, start, test, test:security, lint, migrate, create-super-admin, inventory
```

### 2.2 Request pipeline

```
request
 → requestId → pino-http (redacted) → helmet → cors (allowlist) → rate limit (global)
 → express.json (100 kB default; multipart only on upload routes)
 → route:
     authenticate        verify access JWT (pinned algorithm, iss/aud, tokenVersion, active user)
     tenantContext       resolve org: user's org; super admin may act in an org via X-Org-Id (audited)
     authorize(perm)     role → permissions; plus resource rules (ownership / assignment)
     validate(schemas)   Zod: params, query, body → typed, stripped of unknown keys
     controller          → service (all DB access scoped by organizationId) → respond()
 → errorHandler (AppError → { success:false, error:{ code, message, details? }, requestId })
```

### 2.3 Response format (v1)

```json
{ "success": true, "data": { … }, "meta": { "page": 1, "limit": 20, "total": 134, "pages": 7 } }
{ "success": false, "error": { "code": "VALIDATION_FAILED", "message": "…", "details": [ … ] }, "requestId": "…" }
```

Lists support `page`, `limit` (max 100), `sort` (whitelisted fields, `-field` for descending), `search` (escaped, at most 100 characters) and per-resource filters. Legacy adapters keep the old keys (`leads`, `products`, `items`, `bugs`…) and the old limits.

### 2.4 Libraries (to be added)

| Purpose | Library | Reason |
|---|---|---|
| Validation | `zod` (+ `@asteasolutions/zod-to-openapi`) | One schema for validation and docs |
| Security headers | `helmet` | Standard |
| Rate limiting | `express-rate-limit` + `rate-limit-mongo` | Survives restarts; works across instances without Redis |
| Cookies | `cookie-parser` | Refresh cookie |
| Passwords | `bcryptjs` (already installed, pure JS) **or** `argon2` (native) | Keep bcryptjs (cost 12) unless you prefer Argon2id |
| File signatures | `file-type` | Content-based type check |
| Realtime | `socket.io` | Requested |
| Logging | `pino`, `pino-http` | Fast, with redaction |
| Docs | `swagger-ui-express` | Requested |
| Scheduling | `node-cron` (+ Mongo lock document) | Light; safe if more than one instance runs |
| Tests | `vitest`, `supertest`, `mongodb-memory-server` | Tests never touch Atlas |
| Lint | `eslint` (flat config) | No linter today |

Removed after cutover: `express-validator` (replaced by Zod), `multer-storage-cloudinary` (unmaintained; replaced by the storage service using the Cloudinary v2 SDK).

---

## 3. Multi-tenancy design

**Model:** a shared database and shared collections, with an `organizationId` on every tenant-owned document (row-level tenancy).

| Rule | How it is enforced |
|---|---|
| Every tenant record has an `organizationId` | Required by the `tenant` Mongoose plugin on tenant models, after migration 002 |
| Every query is scoped | Services get a `ctx` (`{ orgId, userId, role, permissions }`) and use scoped helpers (`Lead.forOrg(ctx)…`). The plugin **throws** if a `find`, `update` or `delete` on a tenant model has no `organizationId` in its filter (defence in depth). Only explicitly marked platform queries can bypass this, and only for super admins. |
| Writes cannot change the organization | Zod strips `organizationId` from bodies. Services set it from `ctx`. Updates refuse to change it. |
| Cross-organization ids return **404**, not 403 | Lookups always include the organization, so other tenants' ids simply aren't found. No existence leak. |
| Super admin | Platform scope. Reads across organizations only through `/api/v1/platform/*`, or acts *in* one organization with an `X-Org-Id` header. Every such action is written to the audit log. |
| Developers and testers | Organization members. Developers see only projects where they are a `ProjectMember`, and tasks assigned to them (or on those projects). Testers see only their own bug reports. |
| Public website | Has no user. Public endpoints use the **site organization** from config (`PUBLIC_ORG_SLUG=zenitek`). Later, a domain → organization map. |
| Files, sockets, jobs | File records carry `organizationId`, and downloads check it. Socket rooms are `org:<id>`, `user:<id>`, `project:<id>`. Jobs loop per organization. |

Existing records belong to the default organization **ZeniTEK** after migration 002 (DATABASE_DESIGN.md §7). Nothing changes for the public site.

---

## 4. Authentication and session design

### 4.1 Accounts

- **No public registration.** Accounts are created by invitation:
  - the super admin invites client admins;
  - client admins invite developers and testers into their own organization.
  The invitee sets a password through a single-use emailed link (valid 72 hours).
- **Super admin** is created only by `scripts/create-super-admin.js` on the server. It is never created over HTTP.
- **Passwords:** bcrypt cost 12 (or Argon2id). Minimum 10 characters, checked against a small common-password list. Account lockout after 8 failures (15 minutes, increasing).
- **Email verification:** required for client admins and super admins. Invited users are verified by accepting the invitation.
- **Deactivation** blocks login immediately and revokes all sessions (`tokenVersion++`, sessions revoked).

### 4.2 Tokens

| Token | Form | Lifetime | Storage | Notes |
|---|---|---|---|---|
| Access token | JWT HS256 with pinned `algorithms`; `iss`/`aud`; claims `sub` (userId), `org`, `role`, `sid` (session), `tv` (tokenVersion) | 15 min | **Memory only** in the frontend | Sent as `Authorization: Bearer` |
| Refresh token | 256-bit random, opaque | 7 days, sliding; 30-day absolute cap | httpOnly, Secure, SameSite=Lax cookie, path `/api/v1/auth` | Stored **hashed** (SHA-256) in `sessions` |
| Reset / verify / invite token | 256-bit random | 30 min (reset), 24 h (verify), 72 h (invite) | Emailed link | Stored hashed; single use |

**Rotation and reuse detection:**
- Every `POST /auth/refresh` issues a new refresh token and marks the old one used.
- If a used token is presented again, the whole session family is revoked and the event is audited (likely theft).

**Keeping today's multiple portal sessions (A8):**
- The refresh cookie name depends on the portal: `zt_rt_admin`, `zt_rt_dev`, `zt_rt_tester`, `zt_rt_platform`. A person can still be signed in as tester and as client admin in one browser.
- The public-site bug button asks `POST /auth/refresh?portal=tester` (then `client`) only when a non-secret local hint (`zt_portals=tester`) exists. Ordinary visitors make no extra request.
- This also fixes the "new tab loses the session" problem without `rel="opener"`.

**Cookies across sites:** secure cookies need the API to be **same-site** with the website, for example `api.zenitek.in`, or `/api` proxied by the host. A third-party API domain would break cookies in Safari and other browsers. This is a deployment decision; see DEVELOPMENT_PROGRESS.md (decision D1).

### 4.3 Endpoints (summary — full list in API_IMPLEMENTATION_PLAN.md)

`login`, `refresh`, `logout`, `logout-all`, `me`, `forgot-password`, `reset-password`, `verify-email`, `resend-verification`, `change-password`, `accept-invite`, `sessions` (list / revoke), `login-history`.

The legacy `POST /api/auth/login {username, password, role}` keeps working during migration:
- it finds the user by username (migrated accounts keep their usernames) or email;
- it checks that the user's role matches the portal;
- it returns the old shape `{ success, token, expiresIn, user }`, with a short-lived token.

### 4.4 Login history and sessions

- Every login success or failure, refresh-reuse, logout, lockout, password change and reset is written to `audit_logs`, with IP, user agent and session id.
- Users see their own sessions (device, last used) and can revoke them. Admins can revoke all sessions of a user in their own organization.

---

## 5. Roles and permissions

### 5.1 Roles

| Role | Scope | Today's equivalent |
|---|---|---|
| `super_admin` | Platform (all organizations) | none (new) |
| `client_admin` | One organization | `client` (CMS user) |
| `developer` | One organization; assigned work only | `developer` (bug triage) |
| `tester` | One organization; own bug reports | `tester` |

Roles and their permission sets are **seeded system roles** (not editable in their meaning). The super admin can define extra organization roles later, as a subset of `client_admin` permissions. A client admin can never grant permissions it doesn't have itself.

### 5.2 Permission matrix

Legend:
- **✓** allowed within scope.
- **own**: only records the user created.
- **assigned**: only projects or tasks the user is a member of or assigned to.
- **org**: own organization only.
- **all**: every organization (super admin, audited).
- **—**: denied.

| Area | Permission | super_admin | client_admin | developer | tester |
|---|---|---|---|---|---|
| **Platform** | Organizations: create / update / suspend | all | — | — | — |
| | Global settings, system roles | all | — | — | — |
| | Platform audit log | all | — | — | — |
| **Users** | Invite client admins | all | — | — | — |
| | Invite / manage developers and testers | all | org | — | — |
| | Activate / deactivate users, revoke sessions | all | org (not other admins) | — | — |
| | Change role | all | org (developer ↔ tester only) | — | — |
| | View users | all | org | org (names only, for assignment) | — |
| | Own profile (name, avatar, phone, language, password) | ✓ | ✓ | ✓ | ✓ |
| **Organization** | Org settings, branding, contact details | all | org | — | — |
| | Analytics and reports | all | org | assigned (own workload) | own |
| | Org audit log | all | org | — | — |
| **Website CMS** | Products, gallery, sections, installations: create / edit / publish / delete | all | org | — | — |
| | Reviews: moderate / delete | all | org | — | — |
| **Enquiries (leads)** | Read, search, export | all | org | — | — |
| | Update status / notes / assignment | all | org | — | — |
| | Delete (soft) / restore | all | org | — | — |
| **Bugs** | Report a bug (including screenshots) | all | org | — | org |
| | Read | all | org (all) | org (all) | own |
| | Edit / delete own report (until completed) | all | own | — | own |
| | Triage: priority, status, assign, notes | all | — | org | — |
| | Mark completed / reopen | all | — | org | — |
| | Comment on a bug | all | org | org | own bugs |
| | Excel report / summary | all | org (summary) | org | — |
| **Projects** | Create / edit / archive / restore | all | org | — | — |
| | View | all | org | assigned | — |
| | Manage members, milestones | all | org | — | — |
| | Project documents: upload / delete | all | org | assigned (upload, delete own) | — |
| **Tasks** | Create / assign / edit / archive | all | org | — | — |
| | View | all | org | assigned | — |
| | Update status and progress (not approved/rejected) | all | org | assigned | — |
| | Subtasks | all | org | assigned (check items) | — |
| | Comment, attach files | all | org | assigned | — |
| | Submit for review | — | — | assigned | — |
| | Approve / reject submission | all | org | — | — |
| **Notifications** | Own notifications: read / mark read | ✓ | ✓ | ✓ | ✓ |
| | Announcements: create / edit | all | org | — | — |
| | Announcements: read | all | org | org | org |
| **Files** | Download a private file | all | org | if the user can see the parent record | if the user can see the parent record |

Resource rules on top of the matrix, enforced in services:
- **Tester:** bug queries are always filtered by `reportedById = userId`.
- **Developer:** project and task queries are always filtered by membership or assignment. A task can be moved to `in_review` only through *submit*; only `approved`/`rejected` decisions are reserved for reviewers.
- **Completed bugs** cannot be edited or deleted by the reporter (as today).
- **Client admins** cannot deactivate, demote or impersonate super admins or other client admins.

---

## 6. Files, notifications, realtime, email and jobs

### 6.1 Files

`StorageService` interface with `put`, `getSignedUrl`, `delete` and `stream`, and these drivers:
- `cloudinary`: public CMS images. The existing integration stays, moved to the v2 SDK.
- `s3`: an alternative.
- `local`: development only, outside the web root.

| Kind | Visibility | Limits | Check |
|---|---|---|---|
| CMS images (products, gallery, sections, installations) | public CDN | 10 MB; jpg / png / webp | signature (`file-type`), re-encoded by Cloudinary; SVG and HTML rejected |
| Bug screenshots | **private** | 5 MB × 5; png / jpg / webp / gif | signature + extension + MIME |
| Task attachments, project documents | private | 20 MB; images, pdf, docx, xlsx, txt, zip (configurable) | signature allowlist; generated names; never served inline as HTML |
| Avatars | public | 2 MB; jpg / png / webp | signature |

- Private files are downloaded through `GET /api/v1/files/:id/download`. It checks permission on the parent record, then streams the file or redirects to a 5-minute signed URL. The old `/uploads/bugs/*` URLs are served by a legacy route that applies the same check.
- Every file has a `File` record (owner, organization, parent, size, type, checksum) for auditing and clean-up.

### 6.2 Notifications

- `NotificationService.notify(event, recipients, payload)` writes `notifications` documents, emits Socket.IO `notification:new` to `user:<id>` rooms, and queues email for users who opted in.
- **Events:**
  - project assigned or removed;
  - task assigned;
  - task status changed;
  - task submitted, approved or rejected;
  - comment or mention;
  - deadline approaching (24 h) or overdue;
  - bug reported, assigned, completed or overdue;
  - new announcement;
  - new website enquiry (client admin).
- Read / unread, mark all read, unread counter. Retention: 180 days.

### 6.3 Realtime (Socket.IO)

- The handshake carries the access token (`auth.token`). The server verifies it and joins `user:<id>` and `org:<id>`.
- `project:<id>` rooms are joined on request, after checking membership.
- Events: `notification:new`, `task:updated`, `task:comment`, `bug:updated`, `announcement:new`.
- No secrets or other organizations' data are ever broadcast.

### 6.4 Email

- SMTP through nodemailer, with HTML and text templates (lead received, invite, verify, reset, notifications).
- Sending goes through a small queue (`email_outbox` with status and retries), so a slow SMTP server never blocks a request.
- Development uses a console or file driver. Lead personal data is no longer logged.

### 6.5 Jobs (node-cron + Mongo lock)

| Job | Schedule | Purpose |
|---|---|---|
| overdueBugs | hourly | Sets `overdue` flags (today's `syncOverdueFlags`); notifies |
| deadlineReminders | every 30 min | Tasks and milestones due within 24 h, and overdue |
| sessionCleanup | daily | Deletes expired or revoked sessions and expired one-time tokens |
| emailRetry | every 5 min | Retries failed emails with back-off |
| softDeletePurge | daily (optional) | Permanently deletes soft-deleted records older than N days; **off by default** |

---

## 7. Security remediation plan

Each item maps a finding in PROJECT_AUDIT.md §6 to a fix, the phase that delivers it, and the test that proves it.

| Finding | Fix | Phase | Verified by |
|---|---|---|---|
| S1 memory fallback DoS and data loss | Remove all in-memory fallbacks; a DB outage returns 503 | 4 | Test: invalid lead → 400, nothing stored; DB down → 503 |
| S2 public write flooding | Per-IP limits on `POST /leads` and `/reviews` (5/10 min, 20/day); Zod length limits; 32 kB body limit; honeypot field; optional Turnstile/reCAPTCHA (decision); email batching | 1, 4 | Rate-limit and oversize-body tests |
| S3 plain-text credentials | Users in the DB with hashed passwords; env accounts migrated and **forced to change password**; env login removed after cutover | 3 | Migration test; login with env password is refused after cutover |
| S4 destructive seed | Remove `/api/seed` (GET and POST). Dev seed only from the CLI, which refuses production URIs and never deletes without `--reset` on a non-production database | 4 | Route returns 404; script guard test |
| S5 upload XSS | Generated file names with the extension taken from the **detected** type; signature check; SVG and HTML rejected; private storage outside the web root; `Content-Disposition: attachment` for documents | 4, 9 | Upload `.html` / `.svg` disguised as an image → 400 |
| S6 mass assignment | Zod `.strict()` / strip on every update; services copy only allowed fields; Mongoose `strictQuery` and `sanitizeFilter` | 4 | Test: `{"$unset": …}` and unknown fields are ignored |
| S7 weak login limit | Mongo-backed limiter per IP **and** per account; account lockout; `trust proxy` set to the real hop count; atomic counters | 1, 3 | Brute-force test; restart persistence test |
| S8 no revocation, XSS-readable tokens | Short access token in memory; httpOnly refresh cookie with rotation and reuse detection; logout and logout-all; `tokenVersion` | 3, 5 | Refresh-rotation and reuse tests; a token is rejected after logout |
| S9 NoSQL operators in queries | Zod-typed query parameters (strings and enums only); `sanitizeFilter`; whitelisted filters | 1, 4 | `?category[$ne]=x` → 400 |
| S10 public screenshots | Private storage; authorised download; legacy URL route behind authentication | 9 | Anonymous download → 401; other organization → 404 |
| S11 unapproved review exposure | Public review reads filter `approved:true`; admin reads under `/admin` | 4 | Test |
| S12 internal error messages | `AppError` with safe messages; details only in logs (with request id) | 1 | Test: CastError → 404 "Not found" |
| S13 CORS `*` fallback | The server refuses to start in production without an allowlist; `credentials` only with explicit origins | 1 | Config test |
| S14 headers | Helmet (HSTS, frame-ancestors none, no sniff, referrer policy); `x-powered-by` off | 1 | Header snapshot test |
| S15 unvalidated URLs | URL validators (https only; YouTube allowlist for videos; same-site paths for images); frontend iframe allowlist on InstallationPage | 4, 5 | Tests |
| S16 personal data in logs | pino redaction (phone, email, tokens, passwords, cookies) | 1 | Log redaction test |
| S17 host header in exports | Absolute URLs built from the configured `PUBLIC_API_URL` | 4 | Test |
| S18 unbounded uploads | Per-request file count and size caps; per-organization storage quota (setting) | 9 | Test |
| S19 uploads not git-ignored | Add `uploads/` to `.gitignore`; storage outside the repository | 1 | — |
| S20 personal data in quote URL | Home quick form passes data through router state or sessionStorage instead of the query string (frontend change, UI unchanged) | 5 | Test |
| Advisories | `npm audit` for the backend in CI; plan the React Router 7 and Vite upgrades separately | 1, 11 | CI |

Other controls:
- Audit log for every create, update or delete in admin areas, every permission change and every auth event (immutable, append-only collection).
- Secrets only in environment variables; `env.js` validates them at start-up (length, format) and never logs values.
- Security tests are part of `npm test`: a tenant-isolation suite (every endpoint called with another organization's ids), a permission matrix (every role × every endpoint), auth flows, upload abuse and injection.

The frontend-only checks from the QA audit (form validation, honest results) stay. The backend repeats every rule, and it is the authority.

---

## 8. Deployment topology (proposed)

```
 browser ──HTTPS──▶  www.zenitek.in  (Vercel: static frontend)
    │                     │  /api/* and /socket.io/* proxied (same origin), or:
    └──HTTPS──▶  api.zenitek.in  (Node 22 host: Render / Railway / VPS / Azure App Service)
                          │  long-running process (Socket.IO, jobs), behind TLS proxy (trust proxy = 1)
                          ├──▶ MongoDB Atlas (existing cluster; backups enabled)
                          ├──▶ Cloudinary / S3 (files)
                          └──▶ SMTP provider (email)
```

- The backend must run as a **long-running process**, not serverless functions, because of Socket.IO, jobs and in-process scheduling.
- Same-site API (`api.zenitek.in`) or same-origin proxy is required for secure refresh cookies.
- Health: `GET /health` (process) and `GET /ready` (DB, storage, SMTP reachable) for the host's checks.
- Backups: Atlas continuous backup or daily snapshots (7-day point-in-time recovery), plus a monthly `mongodump` kept off-site. Restores are tested once per quarter.
- Logging: JSON logs to the host's log service; error alerts by email.
