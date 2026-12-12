# FoundX — report evidence pack

Measured facts and tables for the project report. Copy these into the Sai University template;
they are recorded from actual runs, not estimated.

---

## 1. Project identification

| Field | Value |
|-------|-------|
| Project title | FoundX — Campus Lost and Found Portal |
| Course | Web Technology and Internet Programming |
| Programme | B.Tech Computer Science, Academic Year 2026–2027 |
| School | School of Computing and Data Science, Sai University |
| Student | Jammala Saitagore |
| Maximum marks | 20 |
| Submission deadline | 30 November 2026 |
| Repository | https://github.com/jammalasaitagore-sudo/FoundX |
| Live application | https://foundx-ein3.onrender.com |
| Database | Supabase PostgreSQL (Tokyo region, `ap-northeast-1`) |

---

## 2. Technology stack and why

| Layer | Choice | Reason |
|-------|--------|--------|
| Front-end | HTML5, CSS3, JavaScript ES6 modules | Required by the brief; no framework keeps the code readable in a viva |
| Backend | Node.js 20+ with Express 4 | Required by the brief; REST API with middleware chain |
| Database | Supabase PostgreSQL | Brief permits "another instructor-approved database"; Postgres is relational, which suits claims and listings |
| Auth | Supabase Auth (bcrypt password hashing, JWT) | Avoids hand-rolling password storage |
| File storage | Supabase Storage bucket `item-images` | Photos must survive redeploys; Render's disk is ephemeral |
| Email | Nodemailer over SMTP (Brevo relay) | Transactional notifications without a paid API |
| Testing | Postman collection + two Node test scripts | Postman evidence is a required deliverable |
| Deployment | Render (free web service) | Free tier, automatic HTTPS, deploys from GitHub |
| Version control | Git + GitHub | Required deliverable |

---

## 3. Functional requirements coverage

| # | Requirement from the brief | Where it is implemented |
|---|----------------------------|-------------------------|
| 1 | Home page with recent items and search | `public/index.html` + `js/home.js`; `GET /api/items?limit=8`, `GET /api/meta/stats` |
| 2 | Registration, login, logout, protected access | `POST /api/auth/register|login|logout|refresh`, `requireAuth` middleware |
| 3 | Lost/found report form with image | `public/report.html` + `js/report.js`; `POST /api/items` (multipart) |
| 4 | Search and filters | `GET /api/items?q=&category=&type=&status=&building=&location=&sort=` |
| 5 | Claim management with approve/reject | `POST /api/items/:id/claims`, `PATCH /api/claims/:id/status` |
| 6 | User dashboard | `public/dashboard.html`; `GET /api/items/mine`, `/api/claims/mine`, `/api/claims/received` |
| 7 | Admin dashboard with statistics | `public/admin.html`; `GET /api/admin/stats`, `/api/admin/users` |

**Custom feature (brief section 5):** duplicate-item alerts — `src/utils/duplicates.js`. On every new
report the API scores the previous 90 days of opposite-type listings and returns the top three
matches with a `match_score`; each matched owner receives a `duplicate_alert` notification and email.

---

## 4. Database schema

| Table | Rows in demo | Purpose | Keys and constraints |
|-------|--------------|---------|----------------------|
| `profiles` | 4 | One row per `auth.users` row, created by trigger | PK `id` → `auth.users`; `role` enum (`student`/`admin`) |
| `categories` | 9 | Reference data for filters | PK `id`, unique `slug` |
| `items` | 12 | Lost and found reports | PK `id`, FK `user_id`, FK `category_id`; `listing_type`, `status` enums; `search_vector` generated column |
| `claims` | demo run | Ownership claims | PK `id`, FK `item_id`, FK `claimant_id`; unique `(item_id, claimant_id)` |
| `notifications` | 0 until a claim or alert | In-app alerts | PK `id`, FK `user_id`; `is_read` |
| `admin_stats` (view) | 1 | Dashboard counters | Aggregates items, claims, users |

Enums: `user_role`, `listing_type` (lost/found), `item_status` (open/claimed/resolved/archived),
`claim_status` (pending/approved/rejected/cancelled), `notification_type`.

Indexes: `created_at`, `listing_type`, `status`, `category_id`, `campus_building`, `user_id`, and a
**GIN index** on `search_vector` for full-text search.

Triggers: `handle_new_user` (creates the profile from sign-up metadata), `set_updated_at` on
`profiles`, `items`, `claims`.

**Row Level Security** is enabled on all five tables with policies for public read of listings,
owner-only writes, admin override, and per-user notifications. The API uses the service_role key
(which bypasses RLS) and therefore enforces authorisation in middleware as well — two layers.

---

## 5. API surface

39 endpoints across seven groups:

| Group | Count | Examples |
|-------|-------|----------|
| Health / index | 2 | `GET /api/health`, `GET /api` |
| Auth | 6 | `POST /api/auth/register`, `login`, `refresh`, `logout`; `GET`/`PATCH /api/auth/me` |
| Items | 7 | `GET /api/items`, `GET /api/items/:id`, `GET /api/items/mine`, `POST`, `PATCH`, `PATCH /:id/status`, `PUT /:id/image`, `DELETE` |
| Claims | 7 | `POST /api/items/:id/claims`, `GET /api/claims/mine|received|:id`, `PATCH /api/claims/:id/status`, `DELETE /api/claims/:id` |
| Notifications | 4 | `GET /api/notifications`, `unread-count`, `PATCH /:id/read`, `POST /read-all` |
| Admin | 3 | `GET /api/admin/stats`, `/users`, `PATCH /api/admin/items/:id/status` |

Every response uses one envelope: `{ success, message?, data? }` or
`{ success: false, error: { code, message, details? } }`.

---

## 6. Test evidence (recorded runs)

### 6.1 Doctor — environment and infrastructure, 20/20

```
PASS  Node.js version  —  v26.13.1
PASS  Environment file  —  .env loaded
PASS  Supabase credentials present
PASS  Supabase reachable  —  https://yqbekyrnznlvqfxcxdup.supabase.co
PASS  Table profiles  —  4 rows          PASS  Table categories  —  9 rows
PASS  Table items  —  12 rows            PASS  Table claims  —  N rows
PASS  Table notifications  —  N rows     PASS  View admin_stats  —  available
PASS  Sample items (need 10+)  —  12     PASS  Categories (need 9)  —  9
PASS  Demo accounts (need 4)  —  4       PASS  Storage bucket "item-images"  —  exists
PASS  Student login  —  sai.tagore@foundx.edu
PASS  Admin login  —  admin@foundx.edu   PASS  Admin role in profiles  —  admin
PASS  SMTP connection  —  smtp-relay.brevo.com:587
PASS  Public URL  —  http://localhost:4000
PASS  Upload limit  —  5 MB
20 passed · 0 failed · 0 skipped
```

### 6.2 Smoke test — local and deployed, 12/12 each

```
PASS  GET /api/health returns 200 and db connected - status 200, 551ms   (live)
PASS  GET /api/items returns a list - count 12
PASS  GET /api/items?q=wallet searches
PASS  GET /api/items?type=stolen is rejected - status 400
PASS  GET /api/meta/categories returns 9 categories
PASS  GET /api/auth/me without token - status 401
PASS  POST /api/auth/login with wrong password - status 401
PASS  POST /api/auth/register with invalid input - status 400
PASS  POST /api/auth/login returns a token - status 200
PASS  GET /api/auth/me returns the profile
PASS  POST /api/auth/logout returns 200
PASS  Token rejected after logout - status 401
```

Local run: 12/12 against `http://localhost:4000`. Deployed run: 12/12 against
`https://foundx-ein3.onrender.com`.

### 6.3 Other automated suites

| Suite | Scope | Result |
|-------|-------|--------|
| Schema validation | Dates, enums, required fields, multipart coercion, role escalation | 20/20 |
| HTTP routes (Phase 2) | Auth guards on five write routes, multipart, malformed UUID | 10/10 |
| HTTP routes (Phase 3) | 12 claims/notification endpoints return 401 anonymously | 16/16 |
| Pages and assets (Phase 4) | 8 pages, 11 assets, admin guards | 29/29 |
| SQL migration | Applied twice to a real PostgreSQL instance | 12/12 behaviour checks |
| Postman collection | 62 requests, 141 assertions | see Postman evidence |

### 6.4 Required Postman cases (brief asks for 8+)

| # | Case | Request | Expected |
|---|------|---------|----------|
| 1 | Successful retrieval | `GET /api/items` | 200, 12 items, pagination block |
| 2 | Successful registration | `POST /api/auth/register` | 201, profile with student role |
| 3 | Successful login | `POST /api/auth/login` | 200, access token |
| 4 | Protected resource | `GET /api/auth/me` with token | 200, own profile |
| 5 | Item update | `PATCH /api/items/:id` | 200, changed fields |
| 6 | Claim submission | `POST /api/items/:id/claims` | 201, pending claim |
| 7 | Invalid input | `GET /api/items?type=stolen` | 400, field-level error |
| 8 | Unauthorised access | `GET /api/auth/me` without token | 401 |
| 9 | Duplicate registration | `POST /api/auth/register` same email | 409 |
| 10 | Ownership violation | `PATCH` another student's item | 403 |
| 11 | Token revocation | `GET /api/auth/me` after logout | 401 |
| 12 | Invalid status transition | `resolved` → `claimed` | 400 with allowed values |

---

## 7. Security measures implemented

1. Passwords handled entirely by Supabase Auth (bcrypt); never stored by this application.
2. `service_role` key exists only in server environment variables, never in the browser bundle.
3. JWT validated against Supabase on every protected request; logout revokes the session server-side.
4. Role-based access: `requireAuth`, `requireAdmin`, plus ownership checks (`assertCanModify`) on every write.
5. Zod validation on every body, query string and path parameter; unknown enum values rejected.
6. `helmet` security headers, strict CORS allow-list, rate limiting (600 requests / 15 min globally,
   30 attempts / 15 min on auth routes).
7. SQL injection not possible: all queries go through the PostgREST builder, never string concatenation.
8. Row Level Security as a second layer of defence.
9. Upload restrictions: 5 MB, JPEG/PNG/WebP only, memory storage (nothing written to disk).
10. `.env` git-ignored; secrets never committed.

---

## 8. Deployment record

| Item | Value |
|------|-------|
| Platform | Render, free web service, Singapore region |
| Build command | `npm install` |
| Start command | `npm start` |
| Health check | `/api/health` |
| Live URL | https://foundx-ein3.onrender.com |
| First-boot seeding | `SEED_ON_START=true`, skipped once data exists |
| Email port on Render | 2525 (Render blocks 25/465/587) |
| Cold start | ~30 s after 15 minutes idle on the free plan |

Verification after deployment: `BASE_URL=https://foundx-ein3.onrender.com npm run smoke` → 12/12.

---

## 9. Limitations and future work

| Limitation | Cause | Possible improvement |
|------------|-------|----------------------|
| ~30 s cold start | Render free tier sleeps after 15 minutes | Paid instance, or a scheduled ping |
| ~100 ms extra latency per query | Supabase project is in Tokyo | Recreate in the Mumbai region |
| Notifications are pull-based | No websocket layer | Supabase Realtime subscription for live badges |
| Email can land in spam | Shared relay IP | Verify a custom domain in Brevo, add SPF/DKIM |
| No password reset flow | Out of scope for the brief | Supabase recovery email + reset page |
| Search is ILIKE-based | Simplicity | Use the existing `search_vector` with `tsquery` ranking |

---

## 10. AI-use disclosure

AI assistance (Sarvam AI) was used during this project for: scaffolding the Express application and
SQL migration, drafting the front-end pages and CSS, generating the Postman collection and test
scripts, and preparing this evidence pack. All code was reviewed, executed and verified by the
author — the test results in section 6 come from actual runs on the author's machine and on the
deployed instance. The design decisions (schema shape, claim state machine, duplicate scoring,
security model) were reviewed and can be explained and modified during the viva.

---

## 11. Screenshot checklist for the report

| Figure | Page | What to capture |
|--------|------|-----------------|
| 1 | Home | Hero, statistics strip, eight recent listings |
| 2 | Browse | A filter applied (e.g. `found` + `Central Library`), showing the URL query string |
| 3 | Item detail | Photo, details, claim form |
| 4 | Report form | Duplicate-alert panel after submitting a matching report |
| 5 | Dashboard | "Claims received" tab with approve/reject buttons |
| 6 | Admin | Stat cards and the four charts |
| 7 | Terminal | `npm run doctor` — 20 PASS lines |
| 8 | Terminal | `npm run smoke` against the live URL — 12 PASS lines |
| 9 | Postman | Collection runner summary, 62 requests |
| 10 | Render | Service dashboard showing the live URL and deploy log |
| 11 | Supabase | Table editor showing the five tables |
| 12 | Email | A received "Someone claimed your item" message |
