# ZeniTEK — Database Design and Migration

| | |
|---|---|
| Date | 2026-11-17 |
| Status | **Proposal awaiting approval.** No migration has been run, and the database has not been contacted. |
| Database | MongoDB Atlas (existing cluster), Mongoose 8 |
| Rules | No collection is dropped, renamed or reset. Every migration is additive, idempotent, has a dry run, and runs on a staging copy before production — only after approval. |

Collection names for existing models are Mongoose's defaults. They are inferred from the model names and will be confirmed by the read-only inventory script before migrating:
- `leads`, `projects`, `reviews`, `products`, `galleries`, `sections`, `bugs`
- `counters` (raw collection)

---

## 1. Conventions (all models)

| Convention | Rule |
|---|---|
| Timestamps | `createdAt`, `updatedAt` on every collection (`timestamps: true`). Backfilled where missing (§7). |
| Tenant field | `organizationId: ObjectId → organizations`, **required and indexed** on every tenant-owned collection (marked **T** below). |
| Soft delete | `deletedAt: Date \| null`, `deletedBy: ObjectId → users \| null` on collections marked **SD**. Default queries exclude soft-deleted records. |
| Actors | `createdBy` / `updatedBy: ObjectId → users` where meaningful. Legacy username strings are **kept** next to new id fields. |
| JSON output | A `toJSON` plugin removes `__v`, `passwordHash` and token hashes; `_id` is kept (the frontend uses it). |
| Strictness | `strict: true`, `strictQuery: true`, `sanitizeFilter: true` (global). |
| Enums | Defined once in `src/constants/enums.js` and imported by both models and Zod. |
| Pagination | Indexes cover the default sort of every list (usually `{ organizationId, createdAt: -1 }`). |

---

## 2. Platform and identity

### organizations
| Field | Type | Notes |
|---|---|---|
| name | String, required, ≤120 | "ZeniTEK" |
| slug | String, required, unique, `^[a-z0-9-]+$` | `zenitek` (used by `PUBLIC_ORG_SLUG`) |
| status | enum `active` \| `suspended` | Suspended: all members are blocked; the public site keeps working read-only |
| domains | [String] | Optional: domains for the public site → organization lookup |
| settings | { timezone `Asia/Kolkata`, defaultLanguage `en`, bugDeadlineDays `7`, whatsappNumber, notificationEmail, storageQuotaMB } | Moves today's hardcoded values into data |
| contact | { email, phone, address } | |
| createdBy | ObjectId → users | |
| timestamps, SD | | |

Indexes: `{ slug: 1 }` unique, `{ status: 1 }`.

### users  (T, except super admins, whose `organizationId` is null)
| Field | Type | Notes |
|---|---|---|
| organizationId | ObjectId \| null | null only for `super_admin` |
| username | String, ≤60, lowercase | **Kept** for migrated env accounts (legacy login and bug history) |
| email | String, lowercase, ≤254 | Login identifier; may be empty for migrated accounts until set |
| name | String, ≤120 | |
| role | enum `super_admin` \| `client_admin` \| `developer` \| `tester` | One role per organization |
| roleId | ObjectId → roles | Optional custom role (subset); defaults to the system role |
| passwordHash | String, `select: false` | bcrypt cost 12 (or Argon2id) |
| passwordChangedAt | Date | |
| mustChangePassword | Boolean | `true` for migrated env accounts |
| tokenVersion | Number, default 0 | Incremented to revoke every session |
| status | enum `invited` \| `active` \| `deactivated` | |
| emailVerifiedAt | Date \| null | |
| failedLoginCount, lockUntil | Number, Date | Account lockout |
| lastLoginAt, lastLoginIp | Date, String | |
| profile | { phone ≤20, avatarFileId, language enum(en,ta,hi,ml,te,kn), title ≤80 } | Fields the user may edit |
| notificationPrefs | { email: Boolean, inApp: Boolean, digest: enum } | |
| legacy | { envRole: `client` \| `developer` \| `tester` } | Records where the account came from |
| timestamps, SD | | |

Indexes:
- `{ organizationId: 1, email: 1 }` unique (partial: email exists)
- `{ organizationId: 1, username: 1 }` unique (partial: username exists)
- `{ role: 1, status: 1 }`

### roles  (system roles have `organizationId` null; custom roles are T)
| Field | Type | Notes |
|---|---|---|
| key | String | `super_admin`, `client_admin`, `developer`, `tester`, or a custom key |
| name, description | String | |
| organizationId | ObjectId \| null | null = system role |
| permissions | [String] | Permission keys (validated against `constants/permissions.js`) |
| isSystem | Boolean | System roles: permissions maintained by migrations, not editable in the UI |

Indexes: `{ organizationId: 1, key: 1 }` unique.

### permissions  (reference collection, seeded)
| Field | Type | Notes |
|---|---|---|
| key | String, unique | e.g. `leads.read`, `bugs.triage`, `tasks.review` |
| group | String | `platform`, `users`, `cms`, `leads`, `bugs`, `projects`, `tasks`, `files`, `notifications` |
| description | String | Shown in the role editor |
| scopes | [enum `all` \| `org` \| `assigned` \| `own`] | Allowed scopes |

The authoritative list is in code (`constants/permissions.js`). This collection mirrors it for the role editor UI and is synchronised by a migration. The permission matrix is in SYSTEM_ARCHITECTURE.md §5.

### sessions
| Field | Type | Notes |
|---|---|---|
| userId | ObjectId → users, indexed | |
| organizationId | ObjectId \| null | |
| portal | enum `platform` \| `admin` \| `dev` \| `tester` | Matches the refresh cookie name |
| familyId | String | Rotation family |
| refreshTokenHash | String, `select: false` | SHA-256 of the current refresh token |
| previousTokenHashes | [String], `select: false`, capped at 5 | For reuse detection |
| userAgent ≤300, ip ≤45, deviceLabel | String | |
| lastUsedAt, expiresAt, absoluteExpiresAt | Date | TTL index on `expiresAt` |
| revokedAt, revokedReason | Date, String | `logout`, `logout_all`, `reuse_detected`, `deactivated`, `password_changed` |

Indexes: `{ userId: 1, revokedAt: 1 }`, `{ familyId: 1 }`, TTL `{ expiresAt: 1 }`.

### one_time_tokens  (invite, verify email, reset password)
Fields:
- `userId`, `organizationId`
- `type` enum `invite` | `verify_email` | `reset_password`
- `tokenHash` (unique)
- `expiresAt` (TTL), `usedAt`
- `createdBy`

### invitations  (T)
Fields:
- `email`, `role`, `invitedBy`, `userId` (the created invited user)
- `status` enum `pending` | `accepted` | `revoked` | `expired`
- `expiresAt`

Index: `{ organizationId: 1, email: 1, status: 1 }`.

---

## 3. Website content and enquiries (existing collections, extended)

Every existing field keeps its **name, type and meaning**. Additions are marked **+**.

### leads  (T, SD) — existing
Existing:
- `name`, `phone`, `state`, `district` (required)
- `whatsappPreference` (Boolean, default true)
- `clientType`, `cropType`, `capacityNeeded` (required enums, unchanged values)
- `message`, `submittedAt`

New (**+**):
- maxlengths: name 80, phone 20, state 60, district 60, message 1000
- `source` enum `quote` | `contact` | `home` | `other`
- `status` enum `new` | `contacted` | `quoted` | `won` | `lost` | `spam` (default `new`)
- `assignedTo` → users
- `notes` [{ text ≤2000, by → users, at }]
- `followUpAt` Date
- `ipHash` (SHA-256 of IP + salt, for abuse limits; no raw IP)
- `language` enum(6)
- timestamps

Indexes: `{ organizationId: 1, createdAt: -1 }`, `{ organizationId: 1, status: 1, createdAt: -1 }`, `{ organizationId: 1, phone: 1 }`.

### projects → model `Installation`  (T, SD) — existing collection, **not renamed**
Existing:
- `title`, `locationName`, `cropDrying`, `dryerType`, `capacity` (required)
- `latitude`, `longitude` (required)
- `imageUrl`, `description`

New (**+**):
- maxlengths
- latitude −90…90, longitude −180…180 (0 allowed)
- `state`, `town`
- `imageFileId`
- `videoUrl` (validated, YouTube only)
- `dryingStats` { originalDays, solarDays, moistureStart, moistureEnd, qualityGrade, priceAdd } (matches the bundled frontend data)
- `published` (default true for existing records)
- `displayOrder`
- `legacyId` (e.g. `loc-1`, to match bundled ids)
- timestamps

Indexes: `{ organizationId: 1, published: 1, displayOrder: 1 }`, `{ organizationId: 1, legacyId: 1 }`.

### reviews  (T, SD) — existing
Existing:
- `name`, `location`, `comment` (required)
- `role`
- `rating` 1–5
- `videoUrl` (validated, YouTube only)
- `approved` (default false)

New (**+**):
- maxlengths: name 80, role 120, location 120, comment 1500
- `approvedBy` → users, `approvedAt`
- `source` enum `website` | `admin` | `seed`
- `ipHash`
- timestamps

Indexes: `{ organizationId: 1, approved: 1, createdAt: -1 }`.

### products  (T, SD) — existing
Existing, unchanged:
- `name`, `slug`, `category` (same enum), `shortDescription`, `description`
- `images` [{ url, publicId, alt, isPrimary }], `features`, `specifications`
- `displayOrder`, `published`
- timestamps

New (**+**): `images[].fileId`, `createdBy`, `updatedBy`.

Unique index changes from `{ slug: 1 }` to **`{ organizationId: 1, slug: 1 }`**. The global index is dropped only after the compound one exists; this needs approval (§7, migration 007).

Indexes: `{ organizationId: 1, published: 1, displayOrder: 1 }`.

### galleries  (T, SD) — existing (model `Gallery`)
Existing, unchanged:
- `title`, `description`, `category` (same enum), `image` { url, publicId, alt }
- `location`, `state`, `productModel`, `capacity`, `lat`, `lng`
- `displayOrder`, `published`
- timestamps

New (**+**): `image.fileId`, `createdBy`, `updatedBy`.

Indexes: `{ organizationId: 1, published: 1, displayOrder: 1 }`, `{ organizationId: 1, category: 1, published: 1 }`.

### sections  (T, SD) — existing
Existing, unchanged:
- `slug`, `title`, `subtitle`, `thumbnail` { url, publicId, alt }, `content`, `highlights`
- `images` [{ url, publicId, alt, caption }]
- `displayOrder`, `published`
- timestamps

New (**+**): `createdBy`, `updatedBy`.

Default `published: false` applies to **new** documents only; existing values are untouched. Unique index changes to `{ organizationId: 1, slug: 1 }` (same procedure as products).

---

## 4. Bug reporting (existing collection, extended)

### bugs  (T, SD) — existing
All existing fields are unchanged:
- `bugNumber`, `title`, `description`, `affectedPage`, steps / expected / actual
- `severity`, `environment`, `category`, `reproducibility`, `affectedElement`, `suggestedFix`
- `context` {…}, `screenshots` [{ url, filename, originalName }]
- `reportedBy` (username), `reporterRole` (`tester` | `client`), `priority`, `status` (`open` | `in-progress` | `completed`)
- `assignedTo` (username), `developerNotes`, `history` [{ at, by, action, note }]
- `submittedAt`, `deadline`, `completedAt`, `completedBy`, `completedLate`, `overdue`

The 7-day deadline becomes `organization.settings.bugDeadlineDays` (default 7).

New (**+**):
- `reportedById`, `assignedToId`, `completedById` → users (backfilled from the usernames; strings kept)
- `history[].byId` → users (new entries only)
- `screenshots[].fileId` → files
- `reporterRole` also accepts `client_admin` going forward (`client` kept for existing records)

Index changes:
- `bugNumber` becomes **unique per organization**: `{ organizationId: 1, bugNumber: 1 }`, only after the duplicate check.
- `{ organizationId: 1, status: 1, deadline: 1 }`
- `{ organizationId: 1, reportedById: 1, createdAt: -1 }`
- `{ organizationId: 1, assignedToId: 1, status: 1 }`
- `{ organizationId: 1, overdue: 1 }`

### bug_comments  (T, SD) — new (gap G2)
Fields:
- `bugId` → bugs
- `authorId` → users, `authorRole`
- `body` ≤5000
- `attachments` [→ files]
- `editedAt`

Index: `{ bugId: 1, createdAt: 1 }`.

### counters — existing raw collection
- `_id: 'bugNumber'` stays as the ZeniTEK counter.
- New organizations use `_id: 'bugNumber:<orgId>'`.
- New counters: `taskNumber:<orgId>`, `projectNumber:<orgId>`.

---

## 5. Projects and tasks (new — brief modules 5–6)

> These are **work** projects. They are not related to the `projects` collection, which holds installation sites (see §3).

### work_projects  (T, SD)
| Field | Type | Notes |
|---|---|---|
| projectNumber | Number | Per organization (`PRJ-n`) |
| name | String, required, ≤160 | |
| description | String ≤10000 | |
| status | enum `planning` \| `active` \| `on_hold` \| `completed` \| `archived` | |
| priority | enum `low` \| `medium` \| `high` \| `critical` | |
| startDate, dueDate | Date | |
| progress | Number 0–100 | Calculated from tasks (cached) |
| milestones | [{ _id, title ≤160, dueDate, status enum `open` \| `done`, completedAt }] | Embedded, small |
| tags | [String ≤30], max 20 | |
| ownerId | → users (client admin) | |
| archivedAt | Date | |
| createdBy, updatedBy, timestamps | | |

Indexes: `{ organizationId: 1, status: 1, dueDate: 1 }`, `{ organizationId: 1, projectNumber: 1 }` unique.

### project_members  (T)
Fields:
- `projectId`, `userId`
- `projectRole` enum `lead` | `member` | `viewer`
- `addedBy`, `addedAt`, `removedAt`

Indexes: `{ projectId: 1, userId: 1 }` unique (partial: not removed), `{ organizationId: 1, userId: 1 }` (the developer's "my projects" list).

### tasks  (T, SD)
| Field | Type | Notes |
|---|---|---|
| taskNumber | Number | Per organization (`TSK-n`) |
| projectId | → work_projects, required | |
| title | String, required, ≤200 | |
| description | String ≤10000 | |
| status | enum `todo` \| `in_progress` \| `in_review` \| `changes_requested` \| `done` \| `archived` | Kanban columns |
| priority | enum `low` \| `medium` \| `high` \| `critical` | |
| assigneeIds | [→ users], max 10 | Must be project members |
| dueDate | Date | |
| progress | Number 0–100 | Developer's estimate |
| subtasks | [{ _id, title ≤200, done Boolean, doneBy, doneAt }] | Embedded |
| order | Number | Position in its Kanban column |
| linkedBugId | → bugs \| null | Optional: a task created from a bug |
| submission | { submittedAt, submittedBy, note ≤5000, attachmentIds [→ files] } | Latest submission |
| review | { decision enum `approved` \| `rejected`, reviewedBy, reviewedAt, feedback ≤5000 } | Latest decision |
| createdBy, updatedBy, timestamps | | |

Indexes: `{ organizationId: 1, projectId: 1, status: 1, order: 1 }`, `{ organizationId: 1, assigneeIds: 1, status: 1, dueDate: 1 }`, `{ organizationId: 1, taskNumber: 1 }` unique.

### task_comments  (T, SD)
Fields:
- `taskId`
- `authorId`
- `body` ≤5000
- `mentions` [→ users]
- `attachmentIds` [→ files]
- `editedAt`

Index: `{ taskId: 1, createdAt: 1 }`.

### task_attachments
This is implemented as `files` records with `parentType: 'task'` (see §6), so every attachment kind shares one access check. A `task_attachments` view is not needed as a separate collection.

### activity_logs  (T) — the activity feed per project, task and bug
Fields:
- `entityType` enum `project` | `task` | `bug` | `lead`
- `entityId`
- `action` (e.g. `status_changed`, `assigned`, `submitted`, `approved`)
- `actorId`
- `changes` { field: [from, to] }
- `at`

Index: `{ organizationId: 1, entityType: 1, entityId: 1, at: -1 }`. Retention: indefinite (small documents).

---

## 6. Cross-cutting collections (new)

### files  (T, SD)
| Field | Type | Notes |
|---|---|---|
| storage | enum `cloudinary` \| `s3` \| `local` | |
| key / publicId | String | Provider key |
| url | String | Public files only |
| visibility | enum `public` \| `private` | |
| originalName ≤255, mimeType, ext, size, checksum (SHA-256) | | `mimeType` / `ext` are **detected**, not taken from the client |
| parentType | enum `bug` \| `bug_comment` \| `task` \| `task_comment` \| `project` \| `product` \| `gallery` \| `section` \| `installation` \| `avatar` | |
| parentId | ObjectId | |
| uploadedBy | → users \| null (public forms) | |

Indexes: `{ organizationId: 1, parentType: 1, parentId: 1 }`, `{ checksum: 1 }`.

### notifications  (T)
Fields:
- `userId`
- `type` (e.g. `task.assigned`, `bug.overdue`, `lead.new`)
- `title` ≤160, `body` ≤500
- `link` (same-site path only)
- `entityType`, `entityId`
- `readAt`
- `createdAt`

Indexes: `{ userId: 1, readAt: 1, createdAt: -1 }`, TTL `{ createdAt: 1 }` at 180 days.

### announcements  (T, SD)
Fields:
- `title` ≤160, `body` ≤5000
- `audience` enum `all` | `developers` | `testers` | `admins`
- `publishAt`, `expiresAt`
- `pinned`
- `createdBy`

Index: `{ organizationId: 1, publishAt: -1 }`.

### messages  (T, SD)
Direct messages between organization members. A small feature, **phase 9, optional**.

Fields: `threadId`, `senderId`, `recipientIds`, `body` ≤5000, `attachmentIds`, `readBy` [{ userId, at }].

Indexes: `{ threadId: 1, createdAt: 1 }`, `{ organizationId: 1, recipientIds: 1, createdAt: -1 }`.

### audit_logs  (append-only)
Fields:
- `organizationId` | null (platform actions)
- `actorId`, `actorRole`
- `action` (e.g. `auth.login.success`, `user.deactivated`, `lead.deleted`, `role.updated`, `platform.org_context`)
- `targetType`, `targetId`
- `ip`, `userAgent`, `requestId`
- `meta` (redacted)
- `at`

Indexes: `{ organizationId: 1, at: -1 }`, `{ actorId: 1, at: -1 }`, `{ action: 1, at: -1 }`.

There is no update or delete API. Retention: 2 years (TTL).

### system_settings
Fields:
- `key` (unique), `value` (Mixed, validated per key)
- `scope` enum `platform` | `org`
- `organizationId`
- `updatedBy`

Examples: maintenance mode, allowed upload types, rate-limit values, `publicOrgSlug`.

### Infrastructure collections
- `migrations`: name, appliedAt, durationMs, dryRun, summary.
- `rate_limits`: `rate-limit-mongo` store, with a TTL.
- `job_locks`: `_id` job name, lockedUntil, owner.
- `email_outbox`: to, template, data (redacted), status, attempts, lastError, nextAttemptAt.

---

## 7. Data migration plan

### 7.1 Safety procedure (every migration)

1. **Backup.** An Atlas snapshot (or `mongodump`) of production immediately before the run, plus a restore test of that snapshot into a staging cluster or database.
2. **Read-only inventory** (`scripts/db-inventory.js`). It makes **no writes** and reports:
   - document counts per collection;
   - documents missing required fields;
   - duplicate `bugNumber` values;
   - duplicate product and section slugs;
   - distinct `reportedBy` and `assignedTo` usernames vs the env accounts;
   - placeholder video URLs;
   - subsidy wording in reviews and sections;
   - existing indexes.
3. **Dry run on staging** (`npm run migrate -- --dry-run`). It prints the exact documents and fields that would change.
4. **Apply on staging**, then run the full test suite and a manual check of the public site and all portals.
5. **Your approval**, then apply on production in a low-traffic window, then smoke-test.

Each migration:
- is **idempotent** (filters on "not yet migrated");
- records itself in `migrations`;
- has a written **rollback** (most are `$unset` of the added fields).

### 7.2 Migrations

| # | Migration | Changes | Rollback |
|---|---|---|---|
| 001 | Create default organization | Inserts `organizations { name: 'ZeniTEK', slug: 'zenitek' }` if absent | Delete that document (if no records reference it) |
| 002 | Backfill tenant | `updateMany({ organizationId: { $exists: false } }, { $set: { organizationId: <zenitek> } })` on `leads`, `projects`, `reviews`, `products`, `galleries`, `sections`, `bugs` | `$unset organizationId` where it equals zenitek |
| 003 | Seed roles and permissions | Upserts the 4 system roles and the permission catalogue | Delete system roles (no user data) |
| 004 | Migrate env accounts to users | For each env account (client → `client_admin`, developers, testers): create a user in ZeniTEK with the **same username**, a bcrypt hash of the current password, `mustChangePassword: true`, `status: active`, `legacy.envRole`. A username present in several roles produces separate users (`<name>`, `<name>-tester`…), with a report. **Passwords are never printed.** | Delete the users created by 004 |
| 005 | Link bug identities | Sets `reportedById`, `assignedToId`, `completedById` by username → user; usernames not found are listed in the report and left null. Strings unchanged. | `$unset` the id fields |
| 006 | Backfill timestamps | leads: `createdAt = submittedAt`; projects and reviews: `createdAt = ObjectId time`; `updatedAt = createdAt` | `$unset` (only where 006 set them; marked by a temporary flag that 006 removes at the end) |
| 007 | Indexes | Creates the new indexes (background). The compound unique indexes `{organizationId, slug}` and `{organizationId, bugNumber}` are created **only if** the inventory found no duplicates. The old global `slug` unique indexes are dropped **only after approval**. | Drop the new indexes; recreate the old ones |
| 008 | Lead and review defaults | leads: `status: 'new'`, `source: 'other'` where missing; projects: `published: true`; reviews: `source: 'website'` (or `'seed'` where the review matches seed data) | `$unset` |
| 009 | Bug screenshots to file records | For each `screenshots[]` entry: create a `files` record (private, local or the chosen storage) and set `fileId`. Files are copied, **not moved**; the original URLs keep working through the legacy route. Runs on the server that holds the files. | Delete the `files` records created by 009 |
| 010 *(optional, needs separate approval)* | Content clean-up | Reviews: clear the placeholder Rick Astley `videoUrl`. Seeded sections and reviews: neutralise the subsidy wording (the rule that subsidies appear only on `/subsidies`). Shows a diff in dry-run mode. | Values are restored from the 010 backup copy stored in `migrations.summary` |

Not migrated:
- In-memory "fallback" leads and reviews. They were never in the database and are lost on restart today; there is nothing to recover.
- `counters._id='bugNumber'`. It is kept as is, so BUG numbers continue without a gap.

### 7.3 Env accounts after migration

- The six accounts keep working with their **current usernames and passwords**, but must set a new password at first sign-in.
- The client admin and super admin(s) add an email address to enable password reset.
- After cutover, `CLIENT_ADMIN_*`, `DEVELOPER_USERS` and `TESTER_USERS` are no longer read and can be removed from `.env`. (A super admin is created by the CLI, not from env.)

---

## 8. Backward compatibility strategy

| Area | Guarantee |
|---|---|
| Collections and fields | No renames and no removals. Existing field names, types and enum values are unchanged. New fields are optional or backfilled. |
| Public endpoints | `/api/leads` (POST), `/api/projects(/:id)`, `/api/reviews`, `/api/public/products(/:slug)`, `/api/public/gallery`, `/api/public/sections(/:slug)`: same URLs, same response keys, served by legacy adapters over the new services and scoped to the site organization. |
| Portal endpoints | `/api/auth/login`, `/api/admin/overview`, `/api/leads*`, `/api/products*`, `/api/gallery*`, `/api/sections*`, `/api/reviews*`, `/api/bugs*`: same request and response shapes until each screen moves to `/api/v1`. Behaviour changes only where the old behaviour was a bug: invalid data now returns 400 instead of 201, and DB down returns 503 instead of fake success. |
| Bug screenshots | Old `/uploads/bugs/<file>` URLs keep resolving (through an authorised legacy route). Excel exports carry the new authorised links. |
| Tokens | Legacy login returns a short-lived token in the old shape. The frontend moves to refresh cookies portal by portal. |
| Removed on purpose | `GET/POST /api/seed` (destructive) is replaced by the CLI. `/uploads/*` without authentication for private files is removed. Both need your approval. |
| Rollout | Legacy adapters stay until every screen uses `/api/v1` and one release cycle has passed. Then they are removed in a separate, approved step. |
| Rollback | Cutover is a start-script switch: going back to `server.js` (old) works because the migrations are additive. The old code ignores the new fields. One exception: the env login is still read by the old code, so the env variables are kept until rollback is no longer needed. |
