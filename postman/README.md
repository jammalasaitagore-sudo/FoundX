# Postman testing — FoundX

## Import

1. Open Postman → **Import** → **File** → choose
   `postman/FoundX.postman_collection.json`.
2. Click the collection **FoundX - Campus Lost and Found API** → **Variables** tab.
3. Set `baseUrl`:
   * local → `http://localhost:4000`
   * deployed → `https://your-service.onrender.com`

## Run

1. Make sure the server is running (`npm start`) and the database is seeded (`npm run seed`).
2. Select the collection → **Run** (Collection Runner) → **Run FoundX**.
3. All 56 requests execute in order and the summary shows **passed / failed** counts.

Order matters: *Login* stores the token used by the protected requests, and *Logout* revokes it
so the final request can prove the token is dead. The runner executes folders top to bottom, so
just use the default order.

## What is covered

| Folder | Requests | Evidence for the brief |
|--------|----------|------------------------|
| 1. Health & index | 2 | Service + database status |
| 2. Authentication | 5 | Register, login, refresh, profile read/update |
| 3. Items | 5 | Retrieval, keyword search, multi-filter + date sort, detail, 404 |
| 4. Meta | 3 | Categories, buildings, statistics |
| 5. Items - write | 13 | Create (JSON), duplicate alert, update, invalid update, status transitions, ownership 403, delete, 404 |
| 6. Claims & notifications | 17 | Two-user claim flow: submit, duplicate 409, self-claim 400, review 403, approve, item auto-claimed, notifications |
| 7. Invalid input | 6 | 400 validation, unknown category, duplicate email, wrong password, unknown route |
| 8. Unauthorised access | 3 | 401 without token, 401 with forged token, protected PATCH blocked |
| 9. Logout | 2 | Session revoked, token rejected afterwards |

That is 56 requests, well past the 8 required test cases, and it covers every category the
brief asks for: successful requests, invalid input, item retrieval, updates, unauthorised access
and the full claim lifecycle.

## Saving evidence for the report

* **Single request:** open a request → **Save Response** → *Save as example*. The example is
  stored inside the collection, so it is exported with it.
* **Whole run:** after a Collection Run, click **Export Results** and keep the JSON, or take a
  screenshot of the run summary.
* Add the screenshots to the report's *Testing* section, one per test case, with the request
  name and the status code visible.

## Phase 2 notes

* The create request is plain JSON. To test a photo upload, switch the body to **form-data**,
  add the same fields, and add a file field named `image` (JPEG, PNG or WebP, under 5 MB).
* The duplicate-alert request deliberately describes the same object as a seeded listing, so it
  returns a non-empty `possible_duplicates` array and notifies that owner.
* The collection deletes what it creates at the end, so it can be run repeatedly.

## Phase 3 notes

* The claims folder needs **two users**, so it logs in as `ananya.rao@foundx.edu` mid-run and
  keeps that token in a second variable. The owner token stays in `accessToken`.
* The order is deliberate: create item → second login → claim → owner approves → item becomes
  `claimed` → notifications appear. Every step asserts on the previous one.
* The last request deletes the test item, so the run leaves the database as it found it.

## Re-running

The register request uses Postman's `{{$timestamp}}` in the email, so it can run repeatedly.
If you do hit "email already exists", that is the duplicate-registration test working.
