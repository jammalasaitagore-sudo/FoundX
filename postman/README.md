# Postman testing — FoundX

Three files, imported together:

| File | What it is |
|------|------------|
| `FoundX.postman_collection.json` | 62 requests in 10 folders, each with assertions |
| `FoundX-Local.postman_environment.json` | Environment pointing at `http://localhost:4000` |
| `FoundX-Render.postman_environment.json` | Environment pointing at the deployed URL |

## Import

1. Postman → **Import** → **File** → select all three files at once.
2. Top-right environment dropdown → choose **FoundX - Local** (or **FoundX - Render**).
3. Collection → **Run** → **Run FoundX**.

All values live in the environment: base URL, demo credentials, tokens and ids. Nothing is
hard-coded in a request, so switching between localhost and the deployed site is one dropdown
change.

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

Pick **FoundX - Render** in the dropdown and run again. If the free instance was asleep, the first
request may take ~30 seconds — let it finish.

To test a different deployment, duplicate the environment and change `baseUrl`.

## Notes

* Register uses Postman's `{{$timestamp}}` in the email, so it can be re-run without hitting the
  duplicate-email check.
* The write folders clean up after themselves, so the collection can run repeatedly against the
  same database.
* Uploading a photo is not in the collection because it needs a local file: switch the create
  request body to **form-data** and add a file field named `image` if you want to demonstrate it.
