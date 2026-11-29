# ZeniTEK — Project Audit (Step 1)

| | |
|---|---|
| Date | 2026-11-17 |
| Scope | Whole repository: `frontend/` (React), `backend/` (Express/MongoDB), root scripts and config |
| Method | Read-only inspection of every backend file and every admin/developer/tester screen, cross-checked against the frontend QA audit (2026-11-12). Key claims were re-verified in the source. |
| Changes made | None. No code was changed, the server was not started, and no database was contacted. |
| Secrets | None appear in this document. Environment variables are referred to by name only. |

Related documents:
- [SYSTEM_ARCHITECTURE.md](SYSTEM_ARCHITECTURE.md): existing vs proposed architecture, role and permission matrix, security remediation plan.
- [DATABASE_DESIGN.md](DATABASE_DESIGN.md): final MongoDB schema, data migration and backward compatibility.
- [API_IMPLEMENTATION_PLAN.md](API_IMPLEMENTATION_PLAN.md): complete endpoint inventory, frontend-to-backend mapping.
- [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md): phased plan, decisions awaiting approval, status.

---

## 1. Summary

ZeniTEK is a working product with three parts, not a blank frontend waiting for a backend:

1. **A public, six-language marketing website.** It has 45 pages, a quote and contact form, an installations map, gallery, stories, products and subsidies.
2. **A Client Admin CMS** at `/admin`. It covers enquiries (leads), products, product sections, gallery, review moderation, bug status and an overview dashboard.
3. **A bug-reporting workflow** for testers and developers:
   - Testers and the client admin report bugs from the live site using a floating button, a screenshot, annotations and a drawer form.
   - Developers triage (priority, status, assignment, notes), complete bugs and export Excel reports, with a 7-day deadline and overdue tracking.

The backend is a compact Express 4 + Mongoose 8 API (about 2,600 lines) that serves all three.

**It is reasonably secure in its basics:**
- Every admin route has a role check.
- Uploads require authentication.
- No hardcoded JWT secret exists.
- Login has timing-safe comparison and a rate limit.

**It has structural limits that block the requested platform:**
- **Users live in environment variables:** 1 client, 2 developer and 3 tester accounts, all with plain-text passwords. There is no User collection, no super admin, no organizations, no refresh tokens and no server-side logout.
- **Silent fallback storage:** an "in-memory fallback" mode silently accepts data, even invalid data, into process memory and reports success. That data is lost on restart.
- **Destructive seeding:** a seed endpoint deletes all projects and reviews, and it can be triggered by a plain GET request.
- **No common data model:** there is no tenant field, no soft delete and no shared response format, and several collections have no timestamps or indexes.
- **Name clash:** the generic brief's "Project/Task" management does not exist in the UI today, and the word *Project* is already used for **installation sites** (the map pins).

**Recommendation:** rebuild the backend in place using a strangler approach. The new modular `/api/v1` runs alongside **legacy-compatible `/api/*` adapters**, so the public site and the three portals keep working unchanged during the rebuild. Then:
- add Organization, User, Session, Role and Permission;
- backfill existing records into one default **ZeniTEK** organization, using additive migrations only;
- add Super Admin, user management and Projects/Tasks as **new** screens in the existing admin design.

Nothing existing is removed: the Tester role, the bug workflow, the CMS, leads, reviews and the six languages all stay.

---

## 2. Technology stack (as found)

| Layer | Found | Notes |
|---|---|---|
| Frontend | React 18.3, Vite 5, Tailwind 3.4, React Router 6, framer-motion 11 (LazyMotion), Leaflet / react-leaflet, lucide-react | JavaScript (no TypeScript). Six languages built per language at build time (`vite.config.js` i18n step). |
| Backend | Node 22 (local), Express 4.22, Mongoose 8.24, express-validator 7, jsonwebtoken 9, bcryptjs 3, multer 2, cloudinary 1.41 + multer-storage-cloudinary 4, nodemailer 6, exceljs 4, cors, dotenv | ESM (`"type": "module"`). No TypeScript, tests, linter or `engines` field. |
| Database | MongoDB Atlas (`mongodb+srv` URI in `.env`) | Collections: `leads`, `projects`, `reviews`, `products`, `galleries`, `sections`, `bugs`, `counters`. |
| Files | Bug screenshots go to local disk (`backend/uploads/bugs`). Sections go to local disk because Cloudinary is not configured. Products and gallery go to Cloudinary (**currently failing**, credentials not set). | Local `uploads/` is empty in the repo. Files may exist on the deployed server (to inventory before migration). |
| Email | nodemailer with SMTP | SMTP not configured, so a mock "ethereal" transport is used and lead emails are not delivered. |
| Deploy | Frontend on Vercel (`vercel.json` rewrites). Backend host not documented. | `start.bat` runs both locally (frontend :3000, backend :5000). |
| Package manager | npm (lockfiles present) | Kept. |

Environment variable names:
- **Defined in `backend/.env`:** `MONGODB_URI`, `PORT`, `JWT_SECRET`, `CLIENT_ADMIN_USERNAME`, `CLIENT_ADMIN_PASSWORD`, `DEVELOPER_USERS`, `TESTER_USERS`, `FRONTEND_URL`.
- **Documented in `.env.example` but not set:** `CLOUDINARY_*`, `SMTP_*`, `ADMIN_EMAIL`, `WHATSAPP_NUMBER`.
- **Frontend `.env`:** `VITE_API_BASE_URL` (points to localhost).

---

## 3. Existing functionality that must be preserved

### 3.1 Public website (all six languages: en, ta, hi, ml, te, kn)

| Feature | Backend dependency today |
|---|---|
| Quote form `/quote` and contact form `/contact` | `POST /api/leads`. The frontend shows success only when `success===true`, and otherwise falls back to WhatsApp. |
| Installations map (home, `/installations`, dryer models page) and `/installations/:id` | `GET /api/projects`, `GET /api/projects/:id`. Bundled static data (35 sites) is used unless the API returns 35 or more. |
| Farmer stories `/stories` | `GET /api/reviews` (approved only). Falls back to bundled samples. |
| Gallery `/gallery` | `GET /api/public/gallery`. The API replaces the bundled gallery when it returns items. |
| CMS products on `/solar-dryer-models` | `GET /api/public/products` |
| Floating bug button and drawer (tester or client signed in) | `POST /api/bugs` (multipart with screenshots and context) |
| Six-language text | **No backend dependency.** Translations live in `frontend/src/i18n` and are built per language. |

### 3.2 Client Admin CMS (`/admin`, role `client`)

| Feature | Endpoints |
|---|---|
| Overview: 6 stat cards and recent enquiries | `GET /api/admin/overview` |
| Enquiries: list, client-side search, sort, CSV export, detail, call or WhatsApp, delete | `GET /api/leads`, `GET/DELETE /api/leads/:id` |
| Products: list, create/edit (multipart, up to 10 images, features, specs), publish, delete, remove image | `/api/products*` |
| Product sections: list, create/edit (thumbnail, highlights, body images), publish, delete, seed defaults | `/api/sections*` |
| Gallery: list, upload/edit, publish, delete | `/api/gallery*` |
| Reviews: list with filter, approve or hide, delete | `GET /api/reviews/all`, `PUT /api/reviews/:id/approve`, `DELETE /api/reviews/:id` |
| Bug status: summary, list (everyone's or mine), detail; report, edit or delete own bugs | `/api/bugs*` |

### 3.3 Developer portal (`/admin/developer`, role `developer`)

- Dashboard: five stat cards, four breakdown charts, lists by reporter, due soon and latest, with a 60-second auto-refresh.
- All / Overdue / Completed lists, with server-side search and filters for status, priority, deadline, category and reporter.
- Triage: priority, status or reopen, assignment, notes and progress note, and **Mark completed**.
- Excel report (4 sheets).
- Endpoints: `GET /api/bugs`, `GET /api/bugs/:id`, `GET /api/bugs/meta`, `PATCH /api/bugs/:id`, `POST /api/bugs/:id/complete`, `GET /api/bugs/reports/summary`, `GET /api/bugs/reports/excel`.

### 3.4 Tester portal (`/admin/tester`, role `tester`)

- Dashboard and My Bugs (own reports only, enforced by the server).
- Detail, report, edit and delete own bugs until they are completed.
- Full-page form and the public-site drawer.

### 3.5 Behaviours to keep

These are behaviours users rely on:
- **Separate sign-in per portal.** A person can be signed in as tester and client in the same browser tab, and the public bug button finds the tester (or client) session.
- **Login per role** via `POST /api/auth/login {username, password, role}`.
- **Bug numbering** `BUG-n` from `counters._id='bugNumber'`, the **7-day deadline**, overdue flags and the history entries.
- **Lead → WhatsApp hand-off:** the server returns a `wa.me` URL, and the frontend accepts only wa.me or api.whatsapp.com links.

---

## 4. Existing backend functionality to reuse

These parts are sound and should be carried into the new structure. They will be refactored, not rewritten.

| Asset | Where | Reuse |
|---|---|---|
| Bug domain model: enums, deadline and overdue logic, `serializeBug`, context sub-schema, screenshot cleanup | `models/Bug.js`, `routes/bugs.js` | Move to `models/Bug` + `services/bug.service`. Keep field names and enums. |
| Bug validation (`validateReport`, length caps, `parseContext` sanitizer) | `routes/bugs.js` | Port to Zod schemas with the same limits. |
| Bug upload pipeline (random names, MIME + extension allowlist, 5 MB × 5, partial-file cleanup) | `config/bugUploads.js` | Basis for the generic upload service; add a file-signature check. |
| Excel export (4 sheets) | `routes/bugs.js` + exceljs | Move to `services/report.service`; fix the host-header URL. |
| Login hardening ideas (timing-equalised unknown user, SHA-256 + timingSafeEqual, per-IP failure counter) | `middleware/auth.js` | Superseded by DB users + bcrypt/Argon2 + persistent rate limiting. Keep the timing-equalisation idea. |
| Regex-escaped, length-capped search; whitelisted filters | `routes/leads.js`, `routes/bugs.js` | Generalise into `utils/query.js` (search, filter, sort, pagination). |
| Default section content (7 sections) and 35 installation seed records | `routes/sections.js`, `routes/seed.js` | Keep only as **dev seed data** run from the command line, never over HTTP or into production. |
| Health endpoint | `server.js` | Split into `/health` (liveness) and `/ready` (DB + storage). |
| CORS allowlist from `FRONTEND_URL` | `server.js` | Keep, and remove the `'*'` fallback. |

---

## 5. Missing functionality

### 5.1 Requested by the brief and absent today

| Area | Missing |
|---|---|
| Accounts | User collection, super admin, registration by invitation, forgot/reset password, email verification, change password, activation/deactivation, login history, session list, "log out everywhere" |
| Tokens | Refresh tokens (rotation, reuse detection), server-side logout and revocation, secure cookies |
| Tenancy | Organizations, tenant field on records, isolation enforcement |
| RBAC | Roles and permissions as data; permission middleware; resource ownership checks beyond bugs |
| Super Admin | Organizations, client admins, developers, roles, global settings, audit logs, account access control |
| Client Admin | User/developer/tester management, team management, announcements, reports and analytics beyond counts, audit log view, org settings, profile settings |
| Projects and tasks | **The whole module.** There is no project, task, Kanban, milestone, submission or approval UI or API. (The existing "projects" are installation sites; see §8.) |
| Notifications | In-app notifications, Socket.IO, email (SMTP not configured), deadline reminders, read/unread |
| Files | Private file storage with authorised download, profile pictures, project documents, task attachments |
| Platform | API versioning, Swagger/OpenAPI, a consistent response format, centralised validation, Helmet, global rate limiting, NoSQL sanitisation, structured logging, automated tests, graceful shutdown |

### 5.2 Gaps inside existing features

| # | Gap |
|---|---|
| G1 | **Enquiries** have no status, notes, follow-up or assignment. Search and sort are client-side over at most 1,000 rows, with no pagination. |
| G2 | **Bugs** have no comments or replies between tester and developer, no notifications, no severity filter, no developer edit or delete, no bulk actions and no pagination (capped at 2,000). |
| G3 | **Installations** have no admin UI, although the backend has CRUD. |
| G4 | **Reviews** have no public submission form, although `POST /api/reviews` exists and the admin text says "submitted on the website". |
| G5 | **Sections** are never read by the public site. Publishing a section has no visible effect, despite the admin text saying "shown in the navbar and as pages". |
| G6 | **CMS gallery items** open a 404 page: the detail page only looks up bundled items. |
| G7 | **CMS products** have no public detail page, and their description and specifications are never shown. |
| G8 | **No user or password management** at all. Accounts can only be changed by editing `.env` on the server. |

---

## 6. Security vulnerabilities

Severity reflects current exposure. File and line references are to the existing backend.

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| S1 | **High** | **Memory-exhaustion DoS and silent data loss.** Any error saving a lead or review (including validation errors such as an invalid enum or a rating of 6) is caught and the payload, up to 10 MB, is pushed into an unbounded in-process array while the API returns success. These public endpoints need no authentication. | `routes/leads.js:54-84`, `routes/reviews.js:72-86`, `server.js:46-47` |
| S2 | **High** | **Public write endpoints have no rate limit, length limits or bot protection.** `POST /api/leads` also sends an email per request, so the database and the inbox can be flooded. | `routes/leads.js:24-34`, `models/Lead.js` (no maxlength), `routes/reviews.js:60` |
| S3 | **High** | **Plain-text credentials.** All six accounts' passwords are stored unhashed in `.env`, and one leaked file exposes every account. Accounts are shared and cannot be audited per person for the client role. | `middleware/auth.js:63-73`, `.env` (checked by property only) |
| S4 | **Medium** | **Destructive seed reachable by GET.** `GET` or `POST /api/seed` deletes **all** projects and reviews (including real customer reviews), with no transaction or confirmation. A failed insert after the delete still reports success. | `routes/seed.js:433-458` |
| S5 | **Medium** | **Stored XSS / arbitrary file hosting.** Section uploads fall back to local disk while Cloudinary is unset. They keep the **client-supplied extension**, and only the client-controlled MIME type is checked, so `.html` or `.svg` files are served from the API origin. | `routes/sections.js:56-76`, `server.js:57-59` |
| S6 | **Medium** | **Mass assignment and operator injection.** `PUT /api/projects/:id` passes `req.body` straight to `findByIdAndUpdate` (`$unset`, `$rename`, any field). | `routes/projects.js:81-92` |
| S7 | **Medium** | **Weak login rate limiting.** It is in memory, resets on restart, and is keyed on `req.ip` without `trust proxy`. Behind a proxy, all users share one bucket, so a lockout affects everyone. There is no per-account lockout, and parallel requests bypass the counter. | `middleware/auth.js:11-39, 52` |
| S8 | **Medium** | **No revocation.** There is no logout or refresh. Tokens stay valid for 8 hours after "sign out", and changing a password does not invalidate them. Tokens sit in `sessionStorage`, where any XSS can read them. | `middleware/auth.js:87-107`; `frontend/src/utils/bugApi.js` |
| S9 | **Low** | **NoSQL operator injection via `?category[$ne]=`** on product and gallery list endpoints (the query is copied into the filter). Public impact is limited by `published:true`. | `routes/products.js:56, 273`; `routes/gallery.js:43, 209` |
| S10 | **Low** | **Uploads served without authentication.** Bug screenshots (which may show sensitive page state) are cached for 30 days, and their URLs are shared in Excel exports. | `server.js:50-59` |
| S11 | **Low** | **`GET /api/reviews/:id` is public and returns unapproved reviews.** | `routes/reviews.js:40-57` |
| S12 | **Low** | **Internal error messages are returned to clients**, such as CastError, validation and Cloudinary errors (no stack traces). | many routes; `server.js:144-147` |
| S13 | **Low** | **CORS falls back to `'*'`** (with `credentials:true`) if `FRONTEND_URL` is unset. Currently set. | `server.js:37-45` |
| S14 | **Low** | **Missing security headers.** No Helmet; `X-Powered-By` is not disabled. | `server.js` |
| S15 | **Low** | **Unvalidated URLs stored** for review `videoUrl`, section thumbnail and image URLs, and project `imageUrl`. On the frontend, `InstallationPage` puts `project.videoUrl` into an iframe without checking it. | `routes/reviews.js:62`; `routes/sections.js:356-414`; `routes/projects.js:46`; `frontend/src/pages/InstallationPage.jsx:102-108` |
| S16 | **Low** | **Lead personal data logged to the console** when email fails, which is every lead today, because SMTP is unset. | `routes/leads.js:101` |
| S17 | **Low** | **Host header reflected** into the screenshot links in the Excel export. | `routes/bugs.js:267, 358` |
| S18 | **Low** | **Unbounded local upload volume.** 20 × 15 MB per section request, with no quota; multer part counts are not limited. | `routes/sections.js:71, 443` |
| S19 | **Low** | **`uploads/` is not git-ignored**, so screenshots could be committed by accident. | `.gitignore` |
| S20 | **Low** | **Personal data in the URL.** The Home quick form puts name and phone into `/quote?…`, which ends up in browser history and server logs. | `frontend/src/pages/HomePage.jsx:78-81`, `QuotePage.jsx` |

There are no **Critical** findings:
- `.env` has never been committed.
- No hardcoded JWT secret exists, and the server refuses to start without a strong one.
- Every CMS and admin route checks the role.

Dependency advisories (from the QA report) still open:
- **React Router 6:** open redirect via backslash. Not exploitable here, because navigation targets are never built from user input.
- **Vite 5 / esbuild:** affects the dev server only.
- The backend dependencies have not been audited with `npm audit` yet (planned in Phase 1).

---

## 7. Authentication and role inconsistencies

| # | Inconsistency | Impact |
|---|---|---|
| A1 | Roles are `client`, `developer` and `tester`. There is **no super admin**, and the brief's "Client Admin" maps to today's `client`. | A super admin and a role mapping must be introduced (`client` → `client_admin`). |
| A2 | **Identity is a username string** (`Bug.reportedBy`, `assignedTo`, `completedBy`, `history.by`). There is no user id. | Renaming or removing an account breaks history and ownership. User ids must be added alongside the strings during migration. |
| A3 | **The same username may exist in several roles**, and each token is tied to the role chosen at login. | Unique `(organizationId, email)` users with one role each per organization. Existing duplicates must be resolved during migration (count them first). |
| A4 | **The client chooses its own role** in the login request. The server checks the credentials against that role's list. | Safe today, but the role should come from the user record. Keep `role` in the legacy login request only as a portal hint. |
| A5 | **Logout is client-side only**, and `GET /api/auth/me` is never used. There is no proactive expiry. On the public site, a 401 from the bug drawer does not clear the stored session. | Server sessions plus refresh, and a `me` check on load. |
| A6 | **The client admin is described as "read-only" for bugs in comments**, but can create, edit and delete its own reports. | Document the real permissions in the matrix. |
| A7 | **Ownership checks are split.** Bug ownership is enforced on the server. Other "ownership" rules (completed bugs cannot be edited) are mirrored in the UI. | All rules move to the server-side permission and ownership layer. |
| A8 | **Multiple portal sessions per tab** exist through per-role `sessionStorage` keys, and the public bug button depends on them. | The new token design must keep this (per-portal refresh cookies; see the architecture document). |

---

## 8. Database design problems

| # | Problem | Fix (see DATABASE_DESIGN.md) |
|---|---|---|
| D1 | **No relations.** Users are not documents, and references are username strings. | `User` collection; `ObjectId` references kept alongside the legacy strings. |
| D2 | **No tenant field** on any collection. | Add `organizationId` (indexed) to every tenant-owned collection and backfill the default organization. |
| D3 | **Naming clash.** The `projects` collection holds **installation sites** (map pins), but the brief's "Project" means work projects. | Keep the `projects` collection for installations (model `Installation`, **no rename or data move**). New work projects go in a `work_projects` collection. |
| D4 | **No timestamps** on `Lead`, `Project` and `Review`. **No indexes** on them, although leads are sorted and filtered by date. | Add `createdAt`/`updatedAt` (backfilled from `submittedAt` or the ObjectId time) and indexes. |
| D5 | **No soft delete.** Every delete is a hard delete, including leads, reviews and bugs (with their screenshots). | `deletedAt`/`deletedBy` plugin. Restore and purge belong to the admin. |
| D6 | **`bugNumber` is indexed but not unique.** The counter is a raw `counters` collection. | Unique `(organizationId, bugNumber)`, checked for duplicates before the index is created. Per-organization counter keys (`bugNumber` stays for ZeniTEK). |
| D7 | **Inconsistent coordinates:** `latitude`/`longitude` on projects vs `lat`/`lng` on gallery. | Keep the stored names (backward compatible). The API exposes both consistently. |
| D8 | **Enums duplicated** between validators and models (product and gallery categories, bug reporter roles). | One source of truth in `constants/`, used by both models and Zod. |
| D9 | **Unused text indexes** on Bug and Product (search uses regex). | Keep the regex search (bounded) or switch to `$text`. Drop unused indexes only after approval. |
| D10 | **Section `published` defaults differ:** the schema says `true`, the POST handler `false`, the form `true`. | One explicit default (`false` = draft), applied only to new documents. |
| D11 | **Lead fields have no maxlength**, and the contact form never sends `whatsappPreference` (the quote form always sends `true`). | Length limits in schema and validation; an explicit field in both forms. |
| D12 | **Placeholder data in the database seed:** the Rick Astley `videoUrl` on 3 seeded reviews, and subsidy wording in seeded reviews and sections. | Optional, approved clean-up migration (see DATABASE_DESIGN.md §8). |

---

## 9. Missing APIs

| Module | Missing endpoints (detailed in API_IMPLEMENTATION_PLAN.md) |
|---|---|
| Auth | refresh, logout, logout-all, forgot / reset password, verify email, change password, sessions list/revoke, login history, accept invitation |
| Users and organizations | CRUD for organizations (super admin); users (invite, list, update, activate/deactivate, reset access); roles and permissions |
| Enquiries | update status, notes and assignment; server-side pagination, search, filter, sort; export |
| Installations | (exist, but no UI) plus validation and soft delete |
| Bugs | comments; pagination; severity filter; developer edit of triage fields only; restore |
| Projects and tasks | the whole module: projects, members, milestones, documents, tasks, subtasks, comments, attachments, status, submit, review, activity |
| Notifications | list, unread count, mark read / read all; Socket.IO events; preferences |
| Announcements, settings, audit, analytics | all new |
| Files | upload, authorised download (signed or streamed), delete, list by owner |
| Platform | `/api/v1` versioning, `/api/docs` (OpenAPI), `/health`, `/ready` |

Backend endpoints that exist but have no UI: `GET /auth/me`, `POST /reviews`, `GET /reviews/:id`, `POST/PUT/DELETE /projects`, `GET/POST /seed`, `GET /public/products/:slug`, `GET /public/sections(/:slug)`, and the bugs `reporterRole` filter.

---

## 10. Non-functional or misleading frontend actions

These were found in the portals. All other actions work end to end. Every endpoint the frontend calls exists in the backend.

| # | Where | Problem |
|---|---|---|
| F1 | Sections admin | "Shown in the navbar and as pages" and "View public page": the public site never reads sections, so publishing has no effect. |
| F2 | Sections form | Changing the slug on edit does nothing (the backend ignores it), and the follow-up image upload then fails with 404. The image upload uses the un-normalised slug. The thumbnail "remove" X is ignored by the server. |
| F3 | Product and section forms | Removing an existing image deletes it on the server **immediately**, and Cancel cannot undo it. |
| F4 | Developer bug triage | **Unsaved notes are discarded** whenever priority, status or assignment changes, or on "Mark as completed". |
| F5 | Reviews admin | Approve and delete on the built-in sample reviews (DB empty or down) are not saved. The notice exists, but the actions still look real. |
| F6 | Gallery (public) | CMS gallery items link to `/gallery/:id`, which shows 404. The "Other" category has no filter chip. |
| F7 | Installations map | Ignores API data unless there are at least 35 records, so new installations added through the API never appear. |
| F8 | CMS list pages | A load failure still shows the "No items yet" empty state. |
| F9 | CMS "Published" switches | Clickable `<div>`s with no keyboard access; the remove-image X is hover-only, so it can't be reached on touch screens. |
| F10 | Sign out | Client-side only. The token stays valid until it expires. |
| F11 | Enquiries | Search and sort happen in the browser over at most 1,000 rows. The server's `search`, `sort` and `limit` are never used. Fallback mode is not shown. |
| F12 | Bug screenshots | They load from `API_ORIGIN/uploads/...`. With a relative API base (as the QA fix allows), screenshots break on Vercel and in the Vite dev proxy, which only forwards `/api`. |

---

## 11. Comparison with the frontend QA report (2026-11-12)

| QA item | Status after QA | Backend implication found now |
|---|---|---|
| Quote and contact forms show honest results; WhatsApp fallback; phone validation | Fixed in frontend | The backend must validate the same rules: 10-digit phone, lengths, enums. Today invalid data returns **201** through the memory fallback (S1), so the honest frontend can still be misled. |
| Contact form no longer sends "Coimbatore" silently; State and District added | Fixed in frontend | The backend requires `state` and `district`. Keep that requirement. |
| `API_BASE` falls back to `/api`; `VITE_API_BASE_URL` must be set in hosting | Fixed in frontend; deployment action open | The backend host and domain are still undecided. Same-site hosting is needed for secure cookies (see architecture). Screenshot URLs depend on it (F12). |
| Rick Astley placeholder videos removed from Stories | Fixed in frontend (URL allowlist) | **Still in the backend seed** (`routes/seed.js:403, 412, 421`; `routes/reviews.js:82`) and possibly in the `reviews` collection. Optional data clean-up D12. |
| Subsidy wording only on `/subsidies` | Applied to the frontend | The backend still emits subsidy wording: the default WhatsApp text (`routes/leads.js:88`), seeded review text, and a seeded `government-subsidies` section. Fix in the rebuild. The admin "Quote and subsidy enquiries" label is internal. |
| React Router and Vite advisories | Open (major upgrades) | No change. Backend `npm audit` is still to run. |
| Per-page link previews need pre-rendering | Open | Out of scope for the backend. |
| Sample reviews may not be real | Open (content) | They come from `routes/seed.js` and `data/sampleData.js`. A content decision is needed. |

---

## 12. Data migration requirements (summary)

Full plan: [DATABASE_DESIGN.md §7–8](DATABASE_DESIGN.md).

1. **Backup first:** an Atlas snapshot or `mongodump`, plus a staging copy. Migrations run on staging before production, and **only with approval**.
2. Create the default organization **ZeniTEK**, and backfill `organizationId` on `leads`, `projects` (installations), `reviews`, `products`, `galleries`, `sections` and `bugs`. This is additive and reversible.
3. Create `User` records from the six env accounts, with hashed passwords and **forced password change** or an invite email. Map the `client` role to `client_admin`.
4. Add user-id references to bugs alongside the existing username strings. History stays untouched.
5. Backfill timestamps on `leads`, `projects` and `reviews`.
6. Check for duplicate `bugNumber` values before creating a unique index. Keep the counter.
7. Remove nothing. No collection renames. Legacy `/api/*` response shapes are kept by adapters.
8. Inventory the files on the deployed backend server (bug screenshots, local section images) before changing storage.
