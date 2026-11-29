# FoundX — Phase notes

Working log for the phased build. Each phase ends with a working, committed state.

---

## Phase 1 — Foundation (complete)

**Goal:** a running Express API backed by a real Supabase Postgres database, with
authentication and read access to seeded listings.

Delivered:

* Repository scaffold: `src/` (config, controllers, middleware, routes, utils), `scripts/`,
  `public/`, `supabase/migrations/`.
* `0001_init.sql` — enums (`user_role`, `listing_type`, `item_status`, `claim_status`,
  `notification_type`), tables `profiles`, `categories`, `items`, `claims`, `notifications`,
  generated `search_vector` + GIN index, `handle_new_user` and `set_updated_at` triggers,
  `is_admin()` helper, RLS policies on all tables, `item-images` storage bucket with policies,
  and the `admin_stats` view.
* `0002_seed_categories.sql` — 9 categories.
* `scripts/seed.js` — 4 demo accounts (1 admin, 3 students) and 12 sample items spread across
  categories, buildings, types and statuses.
* Auth API: register (admin `createUser` + metadata → profile trigger), login, refresh, logout
  (server-side session revocation), `GET`/`PATCH /auth/me` with a field allow-list that blocks
  `role` escalation.
* Items API: paginated list with keyword search, category/type/status/location/building
  filters and 4 sort modes; item detail with view counter and claim count.
* Meta API: categories, buildings, public stats.
* Middleware chain: helmet, CORS allow-list, rate limiting, JSON body parsing, Zod validation,
  bearer-token auth, central error handler with a single error shape.
* `npm run smoke` — 12 automated checks.
* `scripts/configure.mjs` — writes `.env` from three command-line arguments or prompts, so the
  project can be set up without editing any file.
* `postman/FoundX.postman_collection.json` — 26 requests with assertions across 7 folders
  (health, auth, items, meta, invalid input, unauthorised access, logout/revocation). Delivered
  early so API evidence exists for every phase, not only at the end.

Verified locally: server boots, all public routes answer, validation returns 400, protected
routes return 401 without a token, unknown routes return 404 JSON.

**Verification:** the two migrations were executed against a real PostgreSQL instance with
Supabase `auth`/`storage` schema stubs: both apply cleanly, both re-apply cleanly (idempotent),
and 12 behaviour checks pass — profile trigger, metadata mapping, 9 categories, generated
`search_vector` matching, `admin_stats` view, default status, title length constraint, storage
bucket, claims unique constraint, RLS enabled, 5 item policies, `updated_at` trigger.

**Deployment enablement:** `supabase/setup_all.sql` (single paste), `render.yaml` blueprint and
`SEED_ON_START` bootstrap added, so the whole stack can be stood up from a browser with no
local commands.

---

## Phase 2 — Listings write side (complete)

**Goal:** owners can report, edit, resolve and remove listings, with photos stored in Supabase
Storage and automatic duplicate detection.

Delivered:

* `POST /api/items` — accepts JSON **or** `multipart/form-data` with an optional `image`.
  `src/middleware/upload.js` (Multer 2.x, memory storage, 5 MB cap, JPEG/PNG/WebP only) feeds
  `src/utils/storage.js`, which uploads to the `item-images` bucket under `<user-id>/<file>` and
  returns the public URL.
* `PATCH /api/items/:id` — partial update, category accepted as id or slug.
* `PATCH /api/items/:id/status` — state machine in `src/utils/item.schema.js`
  (`STATUS_TRANSITIONS`); illegal moves are rejected with the list of allowed values.
* `PUT /api/items/:id/image` — replaces the photo and deletes the previous object.
* `DELETE /api/items/:id` — removes the row (claims cascade) and the stored image.
* Ownership enforcement: `loadItemForWrite()` + `assertCanModify()` return `403` unless the
  caller posted the item or is an admin.
* **Custom feature: duplicate-item alerts.** `src/utils/duplicates.js` scores the last 90 days of
  opposite-type listings on word overlap (+2 per matched word), same category (+2), same building
  (+2) and open status (+1), returns the top three above a threshold of 4, and inserts a
  `duplicate_alert` notification for each matched owner.
* Validation hardened: dates must be real, not in the future and not older than a year; campus
  building must be from the fixed list; UUIDs validated on every `:id` route (no 500s from
  malformed ids); required-field messages are human readable.
* Dependencies: Multer 1.4 (flagged with advisories) replaced by Multer 2.5; Zod 3 upgraded to
  Zod 4, which clears the remaining `npm audit` finding.
* Postman collection extended to 39 requests: create, duplicate alert, update, invalid update,
  status transitions, ownership 403, delete and the 404 afterwards.

Verified offline (no database needed): 20/20 schema validation checks and 10/10 HTTP route
checks — auth guards on all five write routes, multipart handled without crashing, malformed uuid
returns 400, forged token returns 401.

## Phase 3 — Claims and notifications (complete)

**Goal:** a finder and an owner can be connected through a claim, with a review step and in-app
notifications on both sides.

Delivered:

* `POST /api/items/:id/claims` — submit a claim. Rejected when the item is your own, when the item
  is archived/resolved, and on a second claim for the same item (`409`, backed by the
  `claims_unique_per_user` constraint so the database enforces it too).
* `GET /api/claims/mine`, `GET /api/claims/received`, `GET /api/claims/:id`,
  `GET /api/items/:id/claims`, and an admin-only `GET /api/claims` with `status` / `item_id`
  filters and pagination.
* `PATCH /api/claims/:id/status` — the item owner (or an admin) approves or rejects with an
  optional `review_note`. Approving:
  1. moves the item to `claimed` if it was `open`,
  2. auto-rejects the other pending claims with an explanatory note,
  3. notifies the claimant, and notifies each auto-rejected claimant.
* `DELETE /api/claims/:id` — the claimant withdraws a pending claim (`cancelled`) and the owner is
  notified.
* Notifications API: list with `unread_only` and `unread_count`, `unread-count` for the badge,
  `PATCH /:id/read`, `POST /read-all`.
* `src/utils/notify.js` centralises notification inserts and never lets a notification failure
  break the request that triggered it.

Verified offline: 16/16 route checks — every claims and notification endpoint returns `401`
without a token, a forged token is rejected, and the API index advertises the new routes.

## Phase 4 — Front-end and dashboards (complete)

**Goal:** the actual website, built from the API, responsive and demo-ready.

Delivered (plain HTML5, CSS3, ES modules — no framework, no build step):

* `public/css/app.css` — one design system: CSS custom properties, cards, badges, tables, tabs,
  toasts, CSS-only bar and spark charts, mobile-first breakpoints at 900/760/480 px.
* `public/js/api.js` — fetch wrapper with the bearer token, one `ApiError` type, session storage
  in `localStorage`, `requireLogin()` / `requireAdmin()` guards.
* `public/js/ui.js` — header with mobile nav and logout, toast host, date formatting, HTML
  escaping, item card, empty states, skeleton loaders, busy-button helper.
* `public/index.html` + `home.js` — hero, search that deep-links into browse, live statistics from
  `/api/meta/stats`, eight newest items, "how it works" strip.
* `public/browse.html` + `browse.js` — keyword, category, building, location and type filters, four
  sort modes, pagination, and full URL state (`?q=&type=&page=`) so a filtered view is shareable.
* `public/item.html` + `item.js` — photo, details, claim form with client-side validation, owner
  controls (status change, delete), inline claim review for the owner, similar listings.
* `public/report.html` + `report.js` — create a listing with image preview and size check; on
  success it shows the duplicate matches the API returned.
* `public/login.html`, `register.html` — field-level validation, error mapping from the API's
  `details` array, redirect back to the page the user came from.
* `public/dashboard.html` + `dashboard.js` — summary counters and four tabs: my listings (with
  claim counts), my claims (with withdraw), claims received (approve/reject), notifications
  (mark read, mark all read).
* `public/admin.html` + `admin.js` — six stat cards, four charts (category, 7-day trend, item
  status, claim status), and listings / claims / users tables with inline status changes.
* New API surface: `GET /api/items/mine`, `GET /api/admin/stats`, `GET /api/admin/users`,
  `PATCH /api/admin/items/:id/status`.

Verified offline: 29/29 checks — all nine pages and eleven assets return 200, every page loads its
module, and the three admin endpoints plus `/items/mine` return `401` without a token.

## Phase 4.5 — Email notifications (complete)

* `src/utils/mailer.js` — Nodemailer transport built from `SMTP_*` env vars, pooled, with 10 s
  timeouts. `sendMail()` never throws: a dead SMTP server cannot fail an API request.
  Without configuration it logs `[mail] skipped` once and continues.
* `src/utils/email.templates.js` — welcome and notification templates, inline-styled, with a
  plain-text fallback and links built from `PUBLIC_URL`.
* `src/utils/notify.js` — after inserting in-app notifications it looks up each recipient's email
  once and sends in the background (`void`), so the API response is never delayed by SMTP.
* Registration sends a welcome email (fire and forget).
* `npm run email:test` verifies the connection and sends a real message; `configure.mjs --smtp`
  writes the six settings into `.env` without touching the Supabase values.
* Documented the Render caveat: outbound 25/465/587 are blocked, so use 2525 or an HTTP API.

Verified offline: mailer reports `not_configured` and skips cleanly, `verifyMailer()` returns a
readable reason, both templates render with no `undefined` and build absolute links, and the
`--smtp` command updates `.env` in place while preserving the Supabase keys.

## Phase 5 — Deliverables

* Postman collection: 10+ requests with saved example responses (success, invalid input,
  retrieval, update, claim submission, unauthorised access).
* Project report in the Sai University format, with screenshots and AI-use disclosure.
* Deployment to Render + final README polish.
