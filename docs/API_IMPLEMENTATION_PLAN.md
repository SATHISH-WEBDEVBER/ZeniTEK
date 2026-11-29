# ZeniTEK — API Implementation Plan

| | |
|---|---|
| Date | 2026-11-17 |
| Status | **Proposal awaiting approval** |
| Conventions | Response format, pagination, errors and middleware: SYSTEM_ARCHITECTURE.md §2. Permissions: SYSTEM_ARCHITECTURE.md §5. |

Contents:
1. Existing endpoint inventory, with what happens to each one
2. Proposed `/api/v1` endpoint inventory
3. Real-time events
4. Frontend-to-backend integration mapping
5. Validation rules carried over

Auth column legend:
- **pub**: no login.
- **auth**: any signed-in user.
- Otherwise the permission key (SYSTEM_ARCHITECTURE.md §5.2). Every non-public endpoint is also scoped to the caller's organization.

---

## 1. Existing endpoints (as found) and their future

Legacy adapters are listed as `legacy`: same URL, same JSON shape, served by the new services. Behaviour changes only where the old behaviour was a defect (noted).

| # | Method + path | Today | Future |
|---|---|---|---|
| 1 | GET `/api` | Static index | Keep (lists v1 and docs) |
| 2 | GET `/api/health` | 200 always + `db` flag | Keep. Add `/api/ready` (503 if DB down) |
| 3 | POST `/api/auth/login` | Env accounts, `{username,password,role}` | legacy → `auth.service.login`. Checks the role matches the portal |
| 4 | GET `/api/auth/me` | Unused | legacy → v1 `/auth/me` |
| 5 | GET `/api/admin/overview` | client | legacy → v1 `/analytics/overview` (same keys) |
| 6 | POST `/api/leads` | public; memory fallback | legacy, **rate-limited**, Zod. Invalid → 400 (was a fake 201); DB down → 503 |
| 7 | GET `/api/leads` | client; ≤1000 | legacy (same shape); v1 adds pagination |
| 8 | GET `/api/leads/:id` | client | legacy |
| 9 | DELETE `/api/leads/:id` | client; hard delete | legacy → **soft delete** |
| 10 | GET `/api/projects` | public; memory fallback | legacy → `installations` (published only). No memory fallback |
| 11 | GET `/api/projects/:id` | public; title-substring fallback | legacy (by `_id` or `legacyId`); no substring matching |
| 12 | POST `/api/projects` | client; memory fallback | legacy, Zod (lat/lng 0 allowed) |
| 13 | PUT `/api/projects/:id` | client; **raw req.body** | legacy, Zod whitelist (fixes S6) |
| 14 | DELETE `/api/projects/:id` | client; always "success" | legacy → soft delete; 404 if missing |
| 15 | GET `/api/reviews` | public; approved | legacy (approved only) |
| 16 | GET `/api/reviews/all` | client | legacy |
| 17 | GET `/api/reviews/:id` | **public, unapproved too** | legacy, **approved only** (fixes S11) |
| 18 | POST `/api/reviews` | public; memory fallback | legacy, rate-limited, Zod, `approved:false` |
| 19 | PUT `/api/reviews/:id/approve` | client | legacy |
| 20 | DELETE `/api/reviews/:id` | client | legacy → soft delete |
| 21–22 | GET / POST `/api/seed` | client; **deletes all projects and reviews** | **Removed** (needs approval). Replaced by `scripts/seed-dev.js` |
| 23 | GET `/api/bugs/meta` | developer | legacy |
| 24 | GET `/api/bugs/reports/summary` | developer, client | legacy; no longer writes on GET (the job keeps flags current) |
| 25 | GET `/api/bugs/reports/excel` | developer | legacy; URLs from config, not the Host header |
| 26 | GET `/api/bugs` | 3 roles; testers own only | legacy (same filters, cap 2000) |
| 27 | GET `/api/bugs/:id` | 3 roles | legacy |
| 28 | POST `/api/bugs` | tester, client; multipart | legacy; signature-checked uploads |
| 29 | PUT `/api/bugs/:id` | owner, not completed | legacy |
| 30 | DELETE `/api/bugs/:id` | owner, not completed | legacy → soft delete (screenshots kept until purge) |
| 31 | PATCH `/api/bugs/:id` | developer triage | legacy |
| 32 | POST `/api/bugs/:id/complete` | developer | legacy |
| 33–39 | `/api/products` GET, GET/:id, POST, PUT/:id, PATCH/:id/status, DELETE/:id/images/:imageId, DELETE/:id | client; Cloudinary (not configured) | legacy; Zod on PUT too; ObjectId check → 404; `Boolean("false")` bug fixed; image deleted only **after** a successful save |
| 40–41 | GET `/api/public/products`, `/:slug` | public | legacy (category typed) |
| 42–47 | `/api/gallery` GET, GET/:id, POST, PUT/:id, PATCH/:id/status, DELETE/:id | client | legacy (same fixes as products) |
| 48 | GET `/api/public/gallery` | public | legacy |
| 49–56 | `/api/sections` GET, GET/:slug, POST /seed, POST, PUT/:slug, POST/:slug/images, DELETE/:slug/images/:id, PATCH/:slug/status, DELETE/:slug | client; disk fallback (XSS risk) | legacy; slug changes supported (F2); thumbnail removal supported; GETs never write; storage service |
| 57–58 | GET `/api/public/sections`, `/:slug` | public; **auto-seeds on GET** | legacy; no auto-seed (defaults only from the CLI or "Seed defaults") |
| 59 | GET `/uploads/bugs/*`, `/uploads/*` | public static | **Authorised** legacy file route (S10); public CMS images via CDN |

---

## 2. Proposed `/api/v1` endpoints

### 2.1 Auth (`/api/v1/auth`)

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/login` | pub, rate-limited | `{ identifier (email or username), password, portal }` → `{ accessToken, user, mustChangePassword }` + refresh cookie for that portal |
| POST | `/refresh?portal=` | refresh cookie | Rotates the refresh token; reuse revokes the family |
| POST | `/logout?portal=` | auth | Revokes the session; clears the cookie |
| POST | `/logout-all` | auth | `tokenVersion++`; revokes all sessions |
| GET | `/me` | auth | User, organization, role, permissions |
| POST | `/forgot-password` | pub, rate-limited | Always 200 (no account enumeration); emails a reset link |
| POST | `/reset-password` | pub (token) | Revokes all sessions afterwards |
| POST | `/verify-email` | pub (token) | |
| POST | `/resend-verification` | auth, rate-limited | |
| POST | `/change-password` | auth | Needs the current password; revokes other sessions |
| POST | `/accept-invite` | pub (token) | Sets the name and password; activates the user |
| GET | `/sessions` | auth | Own sessions |
| DELETE | `/sessions/:id` | auth | Revoke one of the user's own sessions |
| GET | `/login-history` | auth | Own login events (from the audit log) |

### 2.2 Platform — super admin (`/api/v1/platform`)

| Method | Path | Auth |
|---|---|---|
| GET / POST | `/organizations` | platform.orgs |
| GET / PATCH | `/organizations/:id` | platform.orgs |
| POST | `/organizations/:id/suspend`, `/reactivate` | platform.orgs |
| GET | `/users` (all organizations; filters org, role, status) | platform.users |
| POST | `/organizations/:id/invite-admin` | platform.users |
| PATCH | `/users/:id` (status, role) | platform.users |
| POST | `/users/:id/revoke-sessions` | platform.users |
| GET / PATCH | `/settings` | platform.settings |
| GET | `/roles`, `/permissions` | platform.roles |
| GET | `/audit-logs` (filters org, actor, action, date) | platform.audit |
| GET | `/analytics` (organizations, users, activity) | platform.audit |

A super admin acting inside one organization uses the normal `/api/v1/*` organization endpoints with an `X-Org-Id` header (audited).

### 2.3 Organization and users (`/api/v1/org`, `/api/v1/users`)

| Method | Path | Auth |
|---|---|---|
| GET / PATCH | `/org` (name, contact, settings: bug deadline days, WhatsApp number, notification email) | org.settings |
| GET | `/users` (page, search, role, status) | users.read |
| POST | `/users/invite` `{ email, name, role: developer\|tester }` | users.manage |
| GET / PATCH | `/users/:id` (name, role developer↔tester, status) | users.manage |
| POST | `/users/:id/deactivate`, `/reactivate`, `/revoke-sessions`, `/resend-invite` | users.manage |
| GET | `/users/assignable?for=bug\|project:<id>` | bugs.triage / projects.manage |
| GET / PATCH | `/profile` (own: name, phone, language, notification prefs) | auth |
| PUT / DELETE | `/profile/avatar` (multipart) | auth |
| GET | `/roles` (organization custom roles) | org.settings |
| POST / PATCH / DELETE | `/roles(/:id)` (subset of client admin permissions) | org.settings |

### 2.4 Enquiries (`/api/v1/leads`)

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/leads` | pub, rate-limited, honeypot | Same fields as today, plus `source`, `language` |
| GET | `/leads` | leads.read | `page, limit, search, status, source, from, to, sort` |
| GET | `/leads/export.csv` | leads.read | Server-side CSV with the same columns as today's local export; formula-safe |
| GET | `/leads/:id` | leads.read | |
| PATCH | `/leads/:id` | leads.update | `status`, `assignedTo`, `followUpAt` |
| POST | `/leads/:id/notes` | leads.update | |
| DELETE | `/leads/:id` | leads.delete | Soft delete |
| POST | `/leads/:id/restore` | leads.delete | |

### 2.5 Website CMS (`/api/v1/cms`) and public content (`/api/v1/public`)

| Resource | Admin endpoints (cms.manage) | Public endpoints (pub) |
|---|---|---|
| Products | `GET/POST /cms/products`, `GET/PATCH/DELETE /cms/products/:id`, `PATCH /:id/status`, `POST /:id/images`, `DELETE /:id/images/:imageId`, `PATCH /:id/images/order` | `GET /public/products`, `GET /public/products/:slug` |
| Gallery | `GET/POST /cms/gallery`, `GET/PATCH/DELETE /cms/gallery/:id`, `PATCH /:id/status` | `GET /public/gallery`, **`GET /public/gallery/:id`** (fixes F6) |
| Sections | `GET/POST /cms/sections`, `GET/PATCH/DELETE /cms/sections/:id` (id-based, so slugs can change), `PATCH /:id/status`, `POST /:id/images`, `DELETE /:id/images/:imageId`, `POST /cms/sections/defaults` | `GET /public/sections`, `GET /public/sections/:slug` |
| Installations | `GET/POST /cms/installations`, `GET/PATCH/DELETE /cms/installations/:id`, `PATCH /:id/status` | `GET /public/installations`, `GET /public/installations/:id` |
| Reviews | `GET /cms/reviews?status=pending\|approved`, `PATCH /cms/reviews/:id` (approve or hide), `DELETE /cms/reviews/:id` | `GET /public/reviews`, `POST /public/reviews` (rate-limited, pending) |
| Restore | `POST /cms/:resource/:id/restore` | — |

Image uploads go through the storage service. In each form, an image removal only takes effect on **Save** (fixes F3).

### 2.6 Bugs (`/api/v1/bugs`)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/bugs` | bugs.read | Same filters as today **+ `severity`, `reporterRole`, `assignedTo=me`, `page`, `limit`** |
| GET | `/bugs/meta` | bugs.read | Enums, developers, reporters, deadline days |
| GET | `/bugs/summary` | bugs.read | Same as today's summary |
| GET | `/bugs/export.xlsx` | bugs.export | |
| POST | `/bugs` | bugs.report | Multipart (screenshots ≤5 × 5 MB) |
| GET | `/bugs/:id` | bugs.read (own for testers) | |
| PATCH | `/bugs/:id` | owner (report fields) **or** bugs.triage (priority, status, assignee, notes) | Field sets checked by role |
| POST | `/bugs/:id/complete`, `/reopen` | bugs.triage | |
| DELETE | `/bugs/:id` | owner, not completed | Soft delete |
| GET / POST | `/bugs/:id/comments` | bugs.comment | New (G2) |
| PATCH / DELETE | `/bugs/:id/comments/:commentId` | author | |
| POST | `/bugs/:id/convert-to-task` `{ projectId }` | projects.manage | Optional link into Projects |

### 2.7 Projects (`/api/v1/projects`) — new

| Method | Path | Auth |
|---|---|---|
| GET | `/projects` (`page, search, status, priority, sort`) | projects.read (assigned for developers) |
| POST | `/projects` | projects.manage |
| GET / PATCH | `/projects/:id` | read / manage |
| POST | `/projects/:id/archive`, `/restore` | projects.manage |
| GET / POST / DELETE | `/projects/:id/members(/:userId)` | read / manage |
| POST / PATCH / DELETE | `/projects/:id/milestones(/:milestoneId)` | projects.manage |
| GET / POST / DELETE | `/projects/:id/documents(/:fileId)` | read / upload (developers: assigned; delete own) |
| GET | `/projects/:id/activity` | projects.read |
| GET | `/projects/:id/board` (tasks grouped by status) | projects.read |

### 2.8 Tasks (`/api/v1/tasks`) — new

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/tasks` (`project, assignee=me, status, priority, due_before, overdue, search, page, sort`) | tasks.read | Developers see only assigned or project-member tasks |
| POST | `/tasks` | tasks.manage | Assignees must be project members |
| GET | `/tasks/:id` | tasks.read | |
| PATCH | `/tasks/:id` | manage (all fields) **or** assigned developer (status ∈ todo / in_progress, progress, subtask checks) | |
| PATCH | `/tasks/:id/move` `{ status, order }` | Kanban drag; same rule as above | |
| POST | `/tasks/:id/subtasks`, PATCH/DELETE `/tasks/:id/subtasks/:subId` | manage; developers may tick | |
| POST | `/tasks/:id/submit` `{ note, attachmentIds }` | Assigned developer → `in_review` | Notifies reviewers |
| POST | `/tasks/:id/review` `{ decision: approved\|rejected, feedback }` | tasks.review | approved → `done`; rejected → `changes_requested` |
| POST | `/tasks/:id/archive`, `/restore` | tasks.manage | |
| GET / POST | `/tasks/:id/comments` | tasks.comment | Mentions notify |
| PATCH / DELETE | `/tasks/:id/comments/:commentId` | author | |
| GET / POST / DELETE | `/tasks/:id/attachments(/:fileId)` | assigned / manage | |
| GET | `/tasks/:id/activity` | tasks.read | |
| GET | `/me/tasks/summary` | developer | Counts by status, due soon, overdue (developer dashboard) |

### 2.9 Notifications, announcements, messages

| Method | Path | Auth |
|---|---|---|
| GET | `/notifications` (`unread, page`) | auth |
| GET | `/notifications/unread-count` | auth |
| POST | `/notifications/:id/read`, `/notifications/read-all` | auth |
| GET / PATCH | `/notifications/preferences` | auth |
| GET | `/announcements` | announcements.read |
| POST / PATCH / DELETE | `/announcements(/:id)` | announcements.manage |
| GET / POST | `/messages/threads`, `/messages/threads/:id` *(optional, phase 9)* | auth (organization members) |

### 2.10 Files

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/files` (multipart, `parentType`, `parentId`) | Permission of the parent | Signature check, size limit per kind |
| GET | `/files/:id` | parent read | Metadata |
| GET | `/files/:id/download` | parent read | Stream or 5-minute signed URL; `Content-Disposition: attachment` for documents |
| DELETE | `/files/:id` | uploader or manager | Soft delete |

### 2.11 Analytics, audit, settings, system

| Method | Path | Auth |
|---|---|---|
| GET | `/analytics/overview` (today's 6 cards + trends) | analytics.read |
| GET | `/analytics/leads?range=` (by status, source, crop, state, week) | analytics.read |
| GET | `/analytics/work?range=` (projects, tasks done, on-time rate, by developer) | analytics.read |
| GET | `/analytics/bugs?range=` | analytics.read |
| GET | `/audit-logs` (organization) | audit.read |
| GET | `/health`, `/ready` | pub |
| GET | `/docs`, `/docs/openapi.json` | pub in development; authenticated in production |

---

## 3. Real-time events (Socket.IO)

| Event | Room | Payload | Sent when |
|---|---|---|---|
| `notification:new` | `user:<id>` | Notification document | Any notification |
| `notification:count` | `user:<id>` | `{ unread }` | Changes |
| `task:updated` | `project:<id>` | `{ taskId, changes }` | Status, assignment or field changes |
| `task:comment` | `project:<id>` | `{ taskId, commentId }` | New comment |
| `project:updated` | `project:<id>` | `{ projectId, changes }` | |
| `bug:updated` | `org:<id>` (developers, client admin) and `user:<reporter>` | `{ bugId, status, priority, assignedTo }` | Triage or completion |
| `announcement:new` | `org:<id>` | Announcement | Published |
| `session:revoked` | `user:<id>` | `{ sessionId }` | Forced sign-out (deactivated, password changed) |

---

## 4. Frontend-to-backend integration mapping

**Rule:** the UI stays as it is. Changes are limited to API calls, auth plumbing and state (loading, empty, error), plus **new** screens for the new modules, built from the existing `AdminLayout`, `StatCard` and form components.

### 4.1 Shared plumbing (phase 5)

| Today | Change |
|---|---|
| `utils/api.js` and `utils/bugApi.js`: tokens in `sessionStorage`; per-role 401 events | One `apiClient` with access tokens in memory, silent refresh on 401 (one retry), `credentials: 'include'`, the portal parameter, and the same `zenitek:*-unauthorized` events so existing screens react the same way |
| `useRoleSession(role)` | Same hook name and return shape (`session`, `login`, `logout`, `expired`). On mount it calls `/auth/refresh?portal=` to restore a session. `logout` calls the server |
| Portals guard themselves (`AdminLoginCard` when there is no session) | Keep. Add `mustChangePassword` → a change-password card inside the same layout, and role-based nav items |
| Public bug button reads `sessionStorage` sessions | Reads the `zt_portals` hint and refreshes via the cookie, so it also works in new tabs |
| `API_ORIGIN` for screenshots | Use `files/:id/download` URLs from the API (fixes F12) |

### 4.2 Public site

| Screen / action | Today | v1 | Frontend change |
|---|---|---|---|
| Quote and contact forms | `POST /api/leads` | `POST /api/v1/leads` | Send `source` (`quote` / `contact`), `language`, an honest `whatsappPreference`, and a honeypot field. UI unchanged |
| Home quick form | Phone in URL query | — | Pass the data through router state (S20) |
| Map, installations | `GET /api/projects`, `/:id` | `/public/installations` | Remove the "≥35 records" rule (F7); merge the API with bundled data by `legacyId`; video URL allowlist |
| Stories | `GET /api/reviews` | `/public/reviews` | Unchanged UI. Optional public review form (G4), if approved |
| Gallery | `GET /api/public/gallery` | `/public/gallery`, `/public/gallery/:id` | Detail page loads CMS items by id (F6); chip for "Other" |
| CMS products | `GET /api/public/products` | `/public/products(/:slug)` | Optional product detail view (G7), if approved |
| Sections | not used | `/public/sections` | **Decision:** wire into pages, or correct the admin text (F1) |
| Bug drawer | `POST /api/bugs` | `POST /api/v1/bugs` | Auth through the cookie session |

### 4.3 Client Admin portal (existing screens)

| Screen | Today's calls | v1 calls | Change |
|---|---|---|---|
| Login | `POST /auth/login` (role=client) | `POST /v1/auth/login` (portal=admin) | Add "Forgot password?" link and change-password card |
| Overview | `GET /admin/overview` | `GET /v1/analytics/overview` | None (same keys) |
| Enquiries list | `GET /leads` (≤1000, client search) | `GET /v1/leads?page&search&status&sort` | Server pagination, search and sort; status column and filter; CSV via `/export.csv` |
| Enquiry detail | `GET`, `DELETE /leads/:id` | + `PATCH`, `POST /notes`, `/restore` | Status, notes and follow-up panel |
| Products | `/products*` | `/v1/cms/products*` | Image removal applied on Save (F3); accessible switch (F9); error state (F8) |
| Sections | `/sections*` | `/v1/cms/sections*` (id-based) | Slug edit and thumbnail removal work (F2) |
| Gallery | `/gallery*` | `/v1/cms/gallery*` | Error state; accessible switch |
| Reviews | `/reviews/all`, `/approve`, DELETE | `/v1/cms/reviews*` | Remove the sample-data mode (F5) |
| Bug status | `/bugs*`, `/bugs/reports/summary` | `/v1/bugs*` | Add comments; pagination |

New Client Admin screens (same layout and components):
- Users (developers and testers: invite, deactivate, role)
- Installations manager (G3)
- Projects, Tasks and Review queue
- Announcements
- Notifications
- Reports and analytics
- Audit log
- Organization settings
- Profile and sessions

### 4.4 Developer portal

| Screen | Today | v1 | Change |
|---|---|---|---|
| Login | `POST /auth/login` (developer) | v1 login (portal=dev) | As above |
| Bug dashboard, lists, detail, triage, Excel | `/bugs*` | `/v1/bugs*` | Keep notes when changing other fields (F4); severity filter; comments; pagination |

New Developer screens:
- My dashboard: tasks due, overdue, recent feedback, unread notifications
- My projects (assigned)
- Kanban board per project
- Task detail: subtasks, progress, comments, attachments, **Submit for review**, feedback history
- Project documents
- Notifications
- Profile

### 4.5 Tester portal

| Screen | Today | v1 | Change |
|---|---|---|---|
| Login, dashboard, My Bugs, detail, report and edit | `/bugs*` | `/v1/bugs*` | Comments (reply to developers); notifications when a bug is assigned or completed |

### 4.6 Super Admin portal — new (`/admin/platform`)

Same `AdminLayout`. Screens:
- Organizations (list, create, suspend)
- Client admins (invite)
- All users
- Roles and permissions (view; custom roles)
- Global settings
- Audit logs
- Platform analytics

The `/admin/login` chooser gains a fourth card: "Platform admin".

### 4.7 States every screen gets

| State | Behaviour |
|---|---|
| Loading | The existing spinners and skeletons |
| Empty | Shown **only** after a successful load (fixes F8) |
| Error | Retry button; message from `error.message`; request id under "Details" |
| Success | Existing toasts |

---

## 5. Validation rules carried over (Zod)

These come from the existing code and the frontend QA rules, so the backend and frontend agree.

| Entity | Rules |
|---|---|
| Lead | name 1–80; phone: 10 digits, optional `+91` / `91` / `0`, spaces and dashes allowed; state and district 1–60; clientType, cropType, capacityNeeded: today's enums; message ≤1000; whatsappPreference boolean |
| Review (public) | name 1–80, location 1–120, role ≤120, comment 10–1500, rating 1–5; videoUrl: YouTube only |
| Bug | Today's limits (title 200, description 5000, page 500, steps 5000, expected / actual / suggested fix 2000, element 300, environment 300), enums; context sanitizer; screenshots ≤5 × 5 MB, png / jpg / webp / gif by signature |
| Product / Gallery / Section | Today's schema limits and enums; slug `^[a-z0-9-]+$`; displayOrder 0–9999; lat −90…90; lng −180…180; image URLs https or same-site path |
| User | email RFC (≤254); name 1–120; password ≥10 and not common; role: allowed values only |
| Project / Task | name / title 1–160 / 200; description ≤10000; dates ISO; due ≥ start; assignees must be members; progress 0–100 |
| Query parameters | Strings and enums only (no objects); `limit` 1–100 (legacy: old caps); `search` ≤100, regex-escaped; `sort` from a per-resource whitelist |
