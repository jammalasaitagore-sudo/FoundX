# FoundX — Campus Lost and Found Portal

A full-stack campus lost-and-found web application for Sai University. Students report lost
items, post found items, search and filter listings, submit ownership claims, and track their
recovery requests. Administrators moderate listings, review claims and see live statistics.

**Stack:** HTML5 / CSS3 / JavaScript ES6+ front-end · Node.js + Express REST API ·
Supabase (PostgreSQL database, Auth, Storage) · Postman for API testing · deployed on a
cloud host.

> Project: *Web Technology and Internet Programming — Individual Project*, B.Tech CSE,
> School of Computing and Data Science, Sai University.

---

## 1. Status

| Phase | Scope | Status |
|-------|-------|--------|
| **Phase 1** | Repository scaffold, Express app, Supabase schema + RLS + storage, categories seed, authentication API, items read/search API, health check | ✅ Complete |
| **Phase 2** | Items create / update / delete, status workflow, image upload to Supabase Storage, duplicate-item alerts | ✅ Complete |
| **Phase 3** | Claims workflow (submit → review → approve/reject), notifications, item auto-status | ✅ Complete |
| **Phase 4** | Front-end: home, browse/search, item detail, auth pages, report form, user dashboard, admin dashboard + charts | ✅ Complete |
| **Phase 4.5** | Email notifications over SMTP (welcome, claim, duplicate alerts) | ✅ Complete |
| Phase 5 | Project report, screenshots, final deployment | ⏳ Next |

**Just want to run it?** [`QUICKSTART.md`](QUICKSTART.md) has the commands in order — install,
write `.env` with one command, seed, start, test in Postman, push.

Detailed per-phase notes live in [`docs/PHASES.md`](docs/PHASES.md). The measured facts, schema
tables, test results and screenshot checklist for the project report are collected in
[`docs/REPORT-CONTENT.md`](docs/REPORT-CONTENT.md).

---

## 2. Architecture

```
Browser (HTML/CSS/ES6 modules)
        │  fetch() + Bearer access token
        ▼
Express REST API  ── service_role key ──▶  Supabase PostgreSQL
  middleware:                                  • profiles, categories, items,
  helmet, cors, rate-limit,                      claims, notifications
  json body, auth, zod validation,             • Row Level Security policies
  central error handler                        • admin_stats view
        │
        └── service_role key ──▶  Supabase Storage bucket `item-images`
                                   (public read, authenticated write)
```

* **Authentication** is handled by Supabase Auth (email + password). The API returns the
  Supabase JWT; the client sends it back as `Authorization: Bearer <token>`. Every protected
  route re-validates the token with Supabase and loads the caller's profile.
* **Authorisation** is enforced twice: in Express middleware (`requireAuth`, `requireAdmin`,
  ownership checks) and in the database by Row Level Security policies, which protect the data
  even if the anon key is used directly.
* The Express server uses the **service_role** key, which bypasses RLS — that is why no
  database call is reachable without passing through our middleware first.

---

## 3. Repository layout

```
FoundX/
├── public/                      # front-end (plain HTML + CSS + ES modules)
│   ├── index.html               # home: hero, search, stats, recent items
│   ├── browse.html              # search + filters + pagination
│   ├── item.html                # item detail, claim form, owner actions
│   ├── report.html              # create a listing (with photo)
│   ├── login.html / register.html
│   ├── dashboard.html           # my listings, my claims, claims received, notifications
│   ├── admin.html               # statistics, charts, moderation tables
│   ├── css/app.css              # design system, responsive
│   └── js/
│       ├── api.js               # fetch wrapper, session, guards
│       ├── ui.js                # header, toasts, cards, formatting
│       └── home/browse/item/report/login/register/dashboard/admin.js
├── postman/
│   ├── FoundX.postman_collection.json           # 62 requests with assertions
│   ├── FoundX.postman_environment.json          # base URL, credentials, tokens
│   └── README.md                                # how to run and save evidence
├── scripts/
│   ├── configure.mjs            # writes .env from your three keys
│   ├── seed.js                  # demo users + 12 sample items
│   ├── smoke-test.js            # end-to-end API checks
│   ├── doctor.js                # one-command environment/database audit
│   └── test-email.js            # verifies SMTP and sends a test message
├── src/
│   ├── config/
│   │   ├── env.js               # environment validation
│   │   ├── supabase.js          # admin + public Supabase clients
│   │   └── constants.js         # campus buildings, enums, page sizes
│   ├── controllers/             # auth, items, items.write, claims, notifications, admin
│   ├── middleware/
│   │   ├── auth.js              # requireAuth, optionalAuth, requireAdmin
│   │   ├── validate.js          # Zod request validation
│   │   └── error.js             # 404 + central error handler
│   ├── routes/                  # auth, items, meta, claims, notifications, admin + index
│   ├── utils/ApiError.js
│   ├── app.js                   # Express app assembly
│   └── server.js                # HTTP server + graceful shutdown
├── supabase/
│   ├── setup_all.sql            # single-paste schema (0001 + 0002 + 0003 + 0004)
│   └── migrations/
│       ├── 0001_init.sql            # schema, triggers, indexes, RLS, storage, stats view
│       ├── 0002_seed_categories.sql # 9 item categories
│       ├── 0003_hardening.sql       # profile privilege guard, content-only updated_at
│       └── 0004_audit_fixes.sql     # profile privacy, atomic view counter
├── .env.example
└── package.json
```

---

## 4. Setup

### 4.1 Create the database (one paste)

1. Open your project at <https://supabase.com/dashboard>.
2. **SQL Editor → New query**.
3. Open `supabase/setup_all.sql`, copy **the whole file**, paste it into the editor and press
   **Run**. It creates every table, index, trigger, RLS policy, the storage bucket and the nine
   categories in one go, and is safe to run twice.
4. **Authentication → Providers → Email**: turn *Confirm email* **off** for the demo so accounts
   work instantly. (Registration still works with it on, because the API creates pre-confirmed
   users, but turning it off avoids surprises.)
5. **Project Settings → API keys**: copy
   * `Project URL` → `SUPABASE_URL`
   * `publishable` key (`sb_publishable_…`, formerly `anon`) → `SUPABASE_ANON_KEY`
   * `secret` key (`sb_secret_…`, formerly `service_role`) → `SUPABASE_SERVICE_ROLE_KEY`

> The **secret** key bypasses Row Level Security. It belongs only in the server environment,
> never in the browser, and never in a commit.

### 4.2 Run locally (optional)

```bash
git clone https://github.com/jammalasaitagore-sudo/FoundX.git
cd FoundX
npm install
cp .env.example .env        # then paste your Supabase values
npm run seed                # creates demo accounts + 12 sample items
npm run dev                 # http://localhost:4000
```

Check it is alive: <http://localhost:4000/api/health> should report `"database": "connected"`.

### 4.3 Demo accounts (created by the seed)

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@foundx.edu` | `FoundX@2026` |
| Student | `sai.tagore@foundx.edu` | `FoundX@2026` |
| Student | `ananya.rao@foundx.edu` | `FoundX@2026` |
| Student | `vikram.nair@foundx.edu` | `FoundX@2026` |

Override the password with `SEED_PASSWORD=... npm run seed`.

---

## 5. The website (Phase 4)

Eight pages, plain HTML5 + CSS3 + ES modules, served by the same Express process:

| Page | URL | What it does |
|------|-----|--------------|
| Home | `/` | Hero, keyword search, live statistics, eight newest listings |
| Browse | `/browse.html` | Keyword, category, building, location filters, 4 sort modes, pagination — all in the URL so links are shareable |
| Item detail | `/item.html?id=…` | Photo, full details, claim form, owner/admin controls, claims list, similar listings |
| Report | `/report.html` | Create a lost/found listing with photo preview and duplicate alerts on success |
| Log in / Sign up | `/login.html`, `/register.html` | Client-side validation, field-level errors |
| My dashboard | `/dashboard.html` | Summary counters, my listings, my claims, claims received (approve/reject), notifications |
| Admin | `/admin.html` | Stat cards, four charts, listings/claims/users tables, inline status changes |

Everything is client-side rendered from the REST API with `fetch` + `async/await`, so the pages
demonstrate modules, DOM manipulation and event handling without any framework or build step.

## 6. Email notifications (SMTP)

Every in-app notification is mirrored to email, and new accounts get a welcome email. Email is
**optional**: without SMTP settings the app logs `[mail] skipped ...` and carries on, so a demo
never breaks because of mail.

| Email | Trigger |
|-------|---------|
| Welcome | A new account is created |
| Someone claimed your item | A student submits a claim on your listing |
| Your claim was approved / rejected | The owner reviews your claim |
| A similar item was just reported | Duplicate detection matches your listing |

### Configure it

```bash
node scripts/configure.mjs --smtp smtp.gmail.com 587 you@gmail.com YOUR_APP_PASSWORD
npm run email:test
```

`npm run email:test` verifies the connection and sends a real message; `npm run email:test -- other@mail.com`
sends to a different address. You can also edit the six `SMTP_*` lines in `.env` by hand.

Provider settings:

| Provider | Host | Port | Password |
|----------|------|------|----------|
| Gmail | `smtp.gmail.com` | 587 | 16-character **App Password** (2-Step Verification must be on) |
| Brevo | `smtp-relay.brevo.com` | 587 or 2525 | SMTP key from the dashboard |
| Mailtrap (testing only) | `sandbox.smtp.mailtrap.io` | 2525 | SMTP credentials from the inbox |
| Outlook / Microsoft 365 | `smtp.office365.com` | 587 | Account or app password |

> **Deploying on Render:** Render blocks outbound SMTP on ports 25, 465 and 587. Use port
> **2525** (Brevo, Mailtrap) or switch to an HTTP email API. Locally all ports work.

Also set `PUBLIC_URL` to the deployed URL so links inside emails point at the right place.

## 7. API reference

Base URL: `http://localhost:4000/api`

All responses share one shape:

```json
{ "success": true,  "message": "…", "data": { } }
{ "success": false, "error": { "code": "validation_error", "message": "…", "details": [ ] } }
```

### Health

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/health` | – | Service + database status, latency |
| GET | `/` | – | Endpoint index |

### Authentication

| Method | Endpoint | Auth | Body / notes |
|--------|----------|------|--------------|
| POST | `/auth/register` | – | `full_name, email, password, roll_number?, department?, phone?` → user + tokens |
| POST | `/auth/login` | – | `email, password` → user + `access_token`, `refresh_token` |
| POST | `/auth/refresh` | – | `refresh_token` → new tokens |
| POST | `/auth/logout` | Bearer | Revokes the current session |
| GET | `/auth/me` | Bearer | Current profile |
| PATCH | `/auth/me` | Bearer | `full_name, roll_number, department, phone, avatar_url` (`role` is not writable) |

### Items (read / search)

| Method | Endpoint | Auth | Query parameters |
|--------|----------|------|------------------|
| GET | `/items` | – | `q, category, type(lost\|found), status, location, building, sort(newest\|oldest\|event_date_desc\|event_date_asc), page, limit` |
| GET | `/items/:id` | – | returns one item, increments `views`, adds `claim_count` |

### Items (write — owner or admin)

| Method | Endpoint | Body | Notes |
|--------|----------|------|-------|
| POST | `/items` | JSON **or** `multipart/form-data` with an optional `image` file | Creates a report. Responds with `possible_duplicates` (custom feature) |
| PATCH | `/items/:id` | any of `title, description, listing_type, category, location, campus_building, event_date, contact_info` | Partial update |
| PATCH | `/items/:id/status` | `status`, optional `note` | Enforces transitions: open → claimed/resolved/archived, claimed → open/resolved/archived, resolved → open/archived, archived → open |
| PUT | `/items/:id/image` | `multipart/form-data`, field `image` | Replaces the photo and deletes the old object from Storage |
| DELETE | `/items/:id` | – | Deletes the item, its claims (cascade) and its image |

Every write route checks ownership: the poster or an administrator, otherwise `403`.

### Claims (Phase 3)

| Method | Endpoint | Auth | Notes |
|--------|----------|------|-------|
| POST | `/items/:id/claims` | Bearer | Submit a claim. Blocked for your own listing, closed items, and a second claim on the same item (409) |
| GET | `/items/:id/claims` | Owner/admin | All claims on one listing |
| GET | `/claims/mine` | Bearer | Claims I submitted |
| GET | `/claims/received` | Bearer | Claims on my listings |
| GET | `/claims/:id` | Claimant/owner/admin | One claim |
| PATCH | `/claims/:id/status` | Owner/admin | `approved` or `rejected`, with optional `review_note`. Approving sets the item to `claimed` and closes competing claims |
| DELETE | `/claims/:id` | Claimant | Withdraw a pending claim (status becomes `cancelled`) |
| GET | `/claims` | Admin | Every claim, filterable by `status` and `item_id` |

### Notifications (Phase 3)

| Method | Endpoint | Auth | Notes |
|--------|----------|------|-------|
| GET | `/notifications` | Bearer | Paginated, `unread_only=true` supported, returns `unread_count` |
| GET | `/notifications/unread-count` | Bearer | For the navbar badge |
| PATCH | `/notifications/:id/read` | Bearer | Mark one as read |
| POST | `/notifications/read-all` | Bearer | Mark everything as read |

Notifications are created automatically: `claim_received` for the owner, `claim_approved` /
`claim_rejected` for the claimant, `duplicate_alert` for matched listings.

### Meta

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/meta/categories` | – | 9 categories |
| GET | `/meta/buildings` | – | campus building list for filters |
| GET | `/meta/stats` | – | headline counts (total / lost / found / resolved) |

#### Example

```bash
curl "http://localhost:4000/api/items?q=wallet&type=found&building=Canteen%20%2F%20Food%20Court&sort=newest&page=1&limit=12"
```

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"sai.tagore@foundx.edu","password":"FoundX@2026"}'
```

```bash
# create a listing with a photo (multipart)
curl -X POST http://localhost:4000/api/items \
  -H "Authorization: Bearer $TOKEN" \
  -F "title=Blue water bottle found in the canteen" \
  -F "description=Found a blue Milton bottle on the canteen table after lunch." \
  -F "listing_type=found" \
  -F "category=bottles" \
  -F "location=Canteen / Food Court" \
  -F "campus_building=Canteen / Food Court" \
  -F "event_date=2026-11-28" \
  -F "image=@bottle.jpg"
```

The response includes `possible_duplicates`: recent listings of the opposite type whose wording,
category or building match, with a `match_score`. Each matched owner receives a
`duplicate_alert` notification.

---

## 8. Database design

| Table | Purpose | Key columns |
|-------|---------|-------------|
| `profiles` | 1:1 with `auth.users`, holds name, roll number, department, phone, `role` (`student`/`admin`) | `id` (FK → `auth.users`) |
| `categories` | reference data for filters | `slug`, `name` |
| `items` | lost/found reports | `listing_type`, `status`, `category_id`, `location`, `campus_building`, `event_date`, `image_url`, generated `search_vector` |
| `claims` | ownership claims on an item | `status` (`pending`/`approved`/`rejected`/`cancelled`), `reviewed_by`, unique `(item_id, claimant_id)` |
| `notifications` | in-app alerts | `type`, `is_read` |
| `admin_stats` (view) | dashboard counters | totals for items, claims, users |

* Triggers: `handle_new_user` (creates the profile on sign-up), `set_updated_at` on every table.
* Indexes on `created_at`, `listing_type`, `status`, `category_id`, `campus_building`, `user_id`
  and a **GIN index** on `search_vector` for full-text search.
* RLS is enabled on all five tables with per-role policies (public read of items, owner writes,
  admin override, per-user notifications).

---

## 9. Testing

```bash
npm run doctor       # one command: env, database, schema, seed, storage, auth, SMTP
npm run smoke        # 12 checks against a running server
```

Covers: health/database status, item listing, keyword search, invalid enum rejection,
categories, unauthenticated access (401), wrong password (401), invalid registration (400),
login, profile fetch, logout, and rejection of the revoked token.

**Postman:** import `postman/FoundX.postman_collection.json` and run it — it targets the deployed
site by default, so no local server or environment is needed. 62 requests with 141 assertions cover
success paths, validation failures, ownership and role checks, unauthorised access and token
revocation — see `postman/README.md`.

---

## 10. Security measures

* Passwords never touch our database — Supabase Auth stores bcrypt hashes.
* `service_role` key only on the server, read from environment variables; `.env` is git-ignored.
* JWT validated on every protected request; logout revokes the session server-side.
* Zod schema validation on every request body/query; unknown enum values rejected.
* `helmet` security headers, strict CORS allow-list, rate limiting (600 req/15 min globally,
  30 attempts/15 min on auth routes).
* Ownership checks before update/delete; `role` cannot be self-assigned.
* RLS policies as a second layer of defence, plus a 5 MB / MIME-restricted storage bucket.

---

## 11. Deployment (Render)

The repository ships a `render.yaml` blueprint, so Render configures the service, the start
command and the health check by itself. See [`docs/DEPLOY.md`](docs/DEPLOY.md) for the
click-by-click version.

```
Build command : npm install
Start command : npm start
Health check  : /api/health
```

Environment variables to set in Render: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `PUBLIC_URL` (the deployed URL), and the `SMTP_*` set if you want
email. Use `SMTP_PORT=2525` — Render blocks outbound 587.

`SEED_ON_START=true` fills an empty database with the demo accounts and 12 sample items on the
first boot, so no shell access or local setup is needed. It runs *after* the port opens, so the
health check never waits for it. It never touches a database that already contains items; set it
to `false` once the data is in place.

After deploying, verify with:

```bash
set BASE_URL=https://your-service.onrender.com
npm run smoke
```

---

## 12. Author

**Jammala Saitagore** — B.Tech CSE, Sai University.
Course: Web Technology and Internet Programming (Academic Year 2026–2027).

AI assistance is disclosed in the project report as required by the course guidelines.
