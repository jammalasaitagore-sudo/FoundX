# Deploying FoundX on Render

Everything below happens in the browser, plus a couple of commands at the end to verify.
No local build is needed — Render runs `npm install` and `npm start` itself.

---

## Before you start

| Check | How |
|-------|-----|
| Repository is on GitHub | `git log --oneline -1` shows `7bfd2c4` or newer |
| Database tables exist | Supabase → Table Editor shows `items`, `claims`, `profiles` |
| App runs locally | `npm start`, then <http://localhost:4000> loads |

---

## Step 1 — Create the service from the blueprint

1. Sign in at <https://dashboard.render.com> with the GitHub account that owns the repo.
2. **New +** → **Blueprint**.
3. Pick `jammalasaitagore-sudo/FoundX`, branch `main` → **Connect**.
4. Render reads `render.yaml` and shows one web service, **foundx**, in the Singapore region on
   the free plan. Click **Apply**.

Not using the blueprint? **New +** → **Web Service** → same repo → Runtime **Node**,
Build `npm install`, Start `npm start`, Health check `/api/health`, Plan **Free**.

---

## Step 2 — Fill in the environment variables

Render prompts for every value marked `sync: false`. Use exactly these:

| Key | Value |
|-----|-------|
| `SUPABASE_URL` | `https://yqbekyrnznlvqfxcxdup.supabase.co` |
| `SUPABASE_ANON_KEY` | your `sb_publishable_…` key |
| `SUPABASE_SERVICE_ROLE_KEY` | your `sb_secret_…` key |
| `PUBLIC_URL` | `https://foundx-ein3.onrender.com` (the live service URL; correct it if your service name differs) |
| `SMTP_HOST` | `smtp-relay.brevo.com` |
| `SMTP_USER` | `c5bf1e001@smtp-brevo.com` |
| `SMTP_PASS` | your Brevo SMTP key |
| `SMTP_FROM` | `FoundX <jammalasaitagore@gmail.com>` |

Already set by `render.yaml` — leave them alone:

| Key | Value | Why |
|-----|-------|-----|
| `NODE_ENV` | `production` | Hides stack traces, combined logs |
| `SMTP_PORT` | `2525` | **Render blocks 587**, Brevo accepts 2525 |
| `SMTP_SECURE` | `false` | 2525 is STARTTLS, not implicit TLS |
| `SEED_ON_START` | `true` | Fills an empty database on first boot |
| `CORS_ORIGINS` | `*` | The front-end is same-origin anyway |
| `SUPABASE_STORAGE_BUCKET` | `item-images` | Photo bucket |
| `MAX_UPLOAD_MB` | `5` | Upload cap |

---

## Step 3 — Watch the first build

The log should show:

```
==> Running build command 'npm install'...
added 94 packages
==> Running start command 'npm start'...
  FoundX - Campus Lost and Found Portal
  Listening: port 10000
  Mode     : production
[seed] Inserted 12 items.
```

`[seed] Inserted 12 items.` appears only on the first boot, while the database is empty. On later
deploys you will see `Seed skipped - 12 items already present.`

---

## Step 4 — Verify

Open `https://<your-service>.onrender.com/api/health`:

```json
{ "success": true, "data": { "status": "ok", "database": "connected", "latency_ms": 140 } }
```

Then the site itself: `https://<your-service>.onrender.com` — home page with statistics and eight
listings. Log in as `sai.tagore@foundx.edu` / `FoundX@2026`, and as `admin@foundx.edu` for the
admin dashboard.

Run the automated suite against the deployed instance:

```cmd
set BASE_URL=https://your-service.onrender.com
npm run smoke
```

Expect `12 passed, 0 failed`.

---

## Step 5 — Tidy up

1. **Turn seeding off**: Environment → `SEED_ON_START` → `false` → Save. Otherwise a future
   deploy against an empty table would re-seed demo data.
2. **Fix `PUBLIC_URL`** if you guessed it wrong — it is used for links inside emails.
3. **Test email from the deployed site**: submit a claim there, and the owner's inbox should get
   "Someone claimed your item". This proves port 2525 works from Render.

---

## Troubleshooting

| Symptom | Cause and fix |
|---------|---------------|
| Build fails on `npm install` | Check the log; usually a transient registry error — **Manual Deploy → Clear build cache & deploy** |
| Health check fails, deploy marked unhealthy | `/api/health` returned 503 → the database is unreachable: wrong Supabase keys or the SQL was never run |
| `"database": "error"` | Same as above. Confirm the SQL from `supabase/setup_all.sql` ran in this project |
| Site loads but no items | `SEED_ON_START` was `false` on the first boot. Set it to `true`, redeploy |
| Login fails with 401 on everything | `SUPABASE_SERVICE_ROLE_KEY` is the publishable key by mistake |
| Email never arrives | Port 587 is blocked on Render. `SMTP_PORT` must be `2525`. Also verify the sender in Brevo |
| `Sender not verified` in logs | Add and verify that address under Brevo → Senders |
| First request takes ~30 s | Free instances sleep after 15 minutes idle; they wake on the next request |
| `Cannot GET /browse` | Use `/browse.html` (or `/browse` — the static handler resolves extensions) |

---

## After the demo

* Rotate the Brevo SMTP key (Brevo → SMTP & API → SMTP keys).
* Rotate the Supabase **secret** key if it was ever shown on screen or pasted into a document.
* Keep `SEED_ON_START=false` so the database is not reset.
* Screenshot the deployed site for the report — an examiner values a live URL more than a local
  one.

---

## Free plan limits worth knowing

* **750 instance hours/month**, one service per account on the truly free tier.
* Sleeps after **15 minutes** idle; wakes on the next request in ~30 seconds.
* 512 MB RAM — plenty for this app.
* Automatic HTTPS on `*.onrender.com`.
* Every push to `main` redeploys automatically (`autoDeploy: true`), which is why you should keep
  `SEED_ON_START=false` once the data is in place.
