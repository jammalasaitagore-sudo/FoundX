# Postman testing — FoundX

Two files, imported together:

| File | What it is |
|------|------------|
| `FoundX.postman_collection.json` | 62 requests in 10 folders, 141 assertions |
| `FoundX.postman_environment.json` | The environment: base URL, demo credentials, tokens |

## Import

1. Postman → **Import** → **File** → select `FoundX.postman_collection.json`.
2. Delete any older FoundX collection first, so the Runner cannot pick a stale copy.
3. Collection → **Run** → **Run FoundX**. Leave the Runner's Environment as **No Environment** —
   the collection keeps its own variables.

That is all. The collection targets the live site (`https://foundx-ein3.onrender.com`) by default,
so no local server and no environment are needed. The environment file is optional — import it only
if you want to switch between the deployed site and localhost.

Every request stores the full URL of the deployed site, and tokens and ids live in the collection
variables, so no environment is needed. To test locally, replace the host in the collection
(Postman: Edit → Find and Replace) with http://localhost:4000. The only literals inside request bodies are throwaway test values — a fake roll
number, a test phone number, a deliberately wrong password.

To test locally instead, change the `baseUrl` collection variable to `http://localhost:4000` and
start the server with `npm start`.

## Demo accounts

Created by `npm run seed`. Password for all four: `FoundX@2026`.

| Role | Email | Environment variable |
|------|-------|----------------------|
| Student | `sai.tagore@foundx.edu` | `userEmail` / `userPassword` |
| Student | `ananya.rao@foundx.edu` | `secondUserEmail` / `secondUserPassword` |
| Student | `vikram.nair@foundx.edu` | (not used by the collection) |
| Admin | `admin@foundx.edu` | `adminEmail` / `adminPassword` |

To point the collection at a different account, edit `userEmail` / `userPassword` in the
environment — no request needs changing.

## What the run covers

| Folder | Requests | Evidence for the brief |
|--------|----------|------------------------|
| 1. Health & index | 2 | Service + database status |
| 2. Authentication | 6 | Register, login (student **and** admin), refresh, profile read/update |
| 3. Items | 5 | Retrieval, keyword search, multi-filter + date sort, detail, 404 |
| 4. Meta | 3 | Categories, buildings, statistics |
| 5. Items - write | 13 | Create, duplicate alert, update, invalid update, status transitions, ownership 403, delete |
| 6. Claims & notifications | 17 | Two-user claim flow, review 403, approval, auto-status, notifications |
| 7. Admin endpoints | 5 | Statistics, users, all claims, **student blocked from admin (403)**, moderation |
| 8. Invalid input | 6 | 400 validation, unknown category, duplicate email, wrong password, unknown route |
| 9. Unauthorised access | 3 | 401 without token, 401 forged token, protected PATCH blocked |
| 10. Logout | 2 | Session revoked, token rejected afterwards |

62 requests, well past the 8 cases the brief asks for.

## Order matters

The collection runs top to bottom and each folder feeds the next:

* Folder 2 stores `accessToken` (student) and `adminToken` (admin).
* Folder 5 stores `createdItemId`, folder 6 stores `claimTargetItemId` and `claimId`.
* Folder 10 revokes the student token, which is why "Reuse the revoked token" can assert 401.

Don't run a single folder in isolation unless the earlier ones have already populated their
variables — or just run the whole collection, which is the point.

## Saving evidence for the report

* **Whole run:** after a Collection Run, click **Export Results**, or screenshot the run summary
  (it shows passed/failed per request — good for the *Testing* chapter).
* **One request:** open it → **Save Response** → *Save as example*. The example travels with the
  collection when exported, so the examiner can see real responses.
* Screenshot the three most telling ones: a 201 claim submission, a 403 ownership violation and a
  400 validation error with the field-level `details` array.

## Switching to the deployed site

The default target is already the deployed site. If the free instance was asleep, the first request
may take ~30 seconds — let it finish rather than stopping the run. To test locally, set `baseUrl` to
`http://localhost:4000` and run `npm start`.

## Notes

* Register uses Postman's `{{$timestamp}}` in the email, so it can be re-run without hitting the
  duplicate-email check.
* The write folders clean up after themselves, so the collection can run repeatedly against the
  same database.
* Uploading a photo is not in the collection because it needs a local file: switch the create
  request body to **form-data** and add a file field named `image` if you want to demonstrate it.
* Each request stores its URL as `raw` + `protocol` + `host` + `path` (+ `query`), which is how
  Postman itself saves a request. A URL stored as `raw` only is displayed as blank by the app and
  sends nothing.
* Tokens and ids are kept in collection variables, not environment variables, so no environment
  has to be selected.
* Open the live site in a browser once before running, to wake the free instance.
