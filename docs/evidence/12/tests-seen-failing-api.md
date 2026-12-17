# API tests seen failing for #12

Each test was written before the code and run once to see it fail. Commands run from `apps/api`. Failure messages trimmed to one line.

| Test | Command | Failure before the code |
| --- | --- | --- |
| ErrorsTest: answers 401 unauthenticated without a token | `vendor/bin/pest tests/Feature/ErrorsTest.php` | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| ErrorsTest: answers 403 wrong_role when a policy says no | `vendor/bin/pest tests/Feature/ErrorsTest.php` | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| ErrorsTest: answers 404 not_found for an unknown path | `vendor/bin/pest tests/Feature/ErrorsTest.php` | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| ErrorsTest: answers 405 method_not_allowed for a known path with the wrong method | `vendor/bin/pest tests/Feature/ErrorsTest.php` | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| ErrorsTest: answers 422 validation_failed with the errors of each field | `vendor/bin/pest tests/Feature/ErrorsTest.php` | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| ErrorsTest: answers 429 rate_limited with Retry-After after the reads limit | `vendor/bin/pest tests/Feature/ErrorsTest.php` | Expected response status code [200] but received 500. (no `reads` limiter yet) |
| ErrorsTest: counts changes apart from reads, per user | `vendor/bin/pest tests/Feature/ErrorsTest.php` | Expected response status code [200] but received 500. (no `changes` limiter yet) |
| FoundationTest: answers 401 in JSON without a token (updated) | `vendor/bin/pest tests/Feature/FoundationTest.php` | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| FoundationTest: answers 404 in JSON for an unknown path (updated) | `vendor/bin/pest tests/Feature/FoundationTest.php` | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| FoundationTest: same 404 for a missing record and someone else's (updated) | `vendor/bin/pest tests/Feature/FoundationTest.php` | Failed asserting that an array has the key 'status'. |
| SchemaTest: never lets a pro day go over capacity or below zero (3, -1) | `vendor/bin/pest tests/Feature/SchemaTest.php`, with the CHECK changed to `CHECK (1 = 1)` on purpose, then restored | Exception [Illuminate\Database\QueryException] not thrown. |
| SchemaTest: keeps one counter per pro and day | same, with the UNIQUE (pro_id, date) line removed on purpose, then restored | Exception [Illuminate\Database\QueryException] not thrown. |
| SchemaTest: keeps one idempotency key per user | same, with `unique(['user_id', 'key'])` removed on purpose, then restored | Exception [Illuminate\Database\QueryException] not thrown. |
| SchemaTest: gives every user the patchwell brand unless told otherwise | same, with the brand column made nullable without a default, then restored | Failed asserting that null is identical to 'patchwell'. |
| TokenTest: gives a seeded person a token and who they are | `vendor/bin/pest tests/Feature/Auth/TokenTest.php` | Expected response status code [201] but received 404. |
| TokenTest: refuses an email nobody has with 422 (unknown, missing, not an email) | `vendor/bin/pest tests/Feature/Auth/TokenTest.php` | Expected response status code [422] but received 404. |
| TokenTest: revokes the current token | `vendor/bin/pest tests/Feature/Auth/TokenTest.php` | Expected response status code [204] but received 404. |
| TokenTest: answers 401 when signing out without a token | `vendor/bin/pest tests/Feature/Auth/TokenTest.php` | Expected response status code [401] but received 404. |
| TokenTest: allows 5 sign-ins a minute from one address | `vendor/bin/pest tests/Feature/Auth/TokenTest.php` | Expected response status code [201] but received 404. |
| ListVisitsTest: lists only the customer's own visits, next date first | `vendor/bin/pest tests/Feature/Visits/ListVisitsTest.php` | Expected response status code [200] but received 404. |
| ListVisitsTest: lists for a pro only the visits where they are the current pro | `vendor/bin/pest tests/Feature/Visits/ListVisitsTest.php` | Expected response status code [200] but received 404. |
| ListVisitsTest: pages 20 at a time with a cursor | `vendor/bin/pest tests/Feature/Visits/ListVisitsTest.php` | Expected response status code [200] but received 404. |
| ListVisitsTest: lists nothing for a pro with no visits | `vendor/bin/pest tests/Feature/Visits/ListVisitsTest.php` | Expected response status code [200] but received 404. |
| ShowVisitTest: shows the customer a scheduled visit with labels written by the server (row 1) | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php` | Expected response status code [200] but received 404. |
| ShowVisitTest: shows the pro the same visit with the customer's name and no actions yet (row 1) | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php` | Expected response status code [200] but received 404. |
| ShowVisitTest: writes the window label for one day and across months | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php` | Failed asserting that null is identical to 'Dec 24'. |
| ShowVisitTest: closes customer changes 48 hours before 10:00 on the visit day, in the property's zone (row 2) | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php` | Failed asserting that null is identical to Array &0 [ |
| ShowVisitTest: keeps the pro's view of row 2 the same as row 1 | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php` | Failed asserting that null is identical to Array &0 []. |
| ShowVisitTest: tells the customer nobody came once the day is over in the property's zone (row 12) | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php` | Failed asserting that null is identical to 'scheduled'. |
| ShowVisitTest: shows the pro a passed date read only (row 12) | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php` | Failed asserting that null is identical to Array &0 [ |
| ShowVisitTest: shows completed and cancelled visits read only to both sides (row 13) | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php` | Failed asserting that null is identical to 'completed'. |
| VisitAccessTest: answers 403 wrong_role when a pro asks for a person on their own visit | `vendor/bin/pest tests/Feature/Visits/VisitAccessTest.php` | Expected response status code [403] but received 404. |
| VisitAccessTest: answers 401 for every visit endpoint without a token (3 endpoints) | `vendor/bin/pest tests/Feature/Visits/VisitAccessTest.php` | Expected response status code [401] but received 404. |
| VisitActionsTest: decides the actions for each row and side (12 cases) | `vendor/bin/pest tests/Unit/VisitActionsTest.php` | Target class [App\Visits\VisitActions] does not exist. |
| HandoffTest: records that the customer asked for a person | `vendor/bin/pest tests/Feature/Visits/HandoffTest.php` | Expected response status code [201] but received 404. |
| HandoffTest: writes the Person Requested event with the acting user's brand | `vendor/bin/pest tests/Feature/Visits/HandoffTest.php` | Expected response status code [201] but received 404. |
| HandoffTest: lets the customer ask for a person when nobody came (row 12) | `vendor/bin/pest tests/Feature/Visits/HandoffTest.php` | Expected response status code [201] but received 404. |
| HandoffTest: refuses a reason outside the fixed list (unknown, missing) | `vendor/bin/pest tests/Feature/Visits/HandoffTest.php` | Expected response status code [422] but received 404. |
| HandoffTest: answers 409 visit_not_movable with the visit when it is final (row 13) | `vendor/bin/pest tests/Feature/Visits/HandoffTest.php` | Expected response status code [409] but received 404. |
| HandoffTest: keeps neither the handoff nor the key when the event cannot be written | `vendor/bin/pest tests/Feature/Visits/HandoffTest.php` | Expected response status code [>=500, < 600] but received 404. |
| IdempotencyTest: answers 400 idempotency_key_required without the header | `vendor/bin/pest tests/Feature/IdempotencyTest.php` | Expected response status code [400] but received 404. |
| IdempotencyTest: replays the saved response for a retry with the same key | `vendor/bin/pest tests/Feature/IdempotencyTest.php` | Expected response status code [201] but received 404. |
| IdempotencyTest: answers 422 idempotency_key_reused for the same key with another body | `vendor/bin/pest tests/Feature/IdempotencyTest.php` | Expected response status code [201] but received 404. |
| IdempotencyTest: leaves no key behind when the request fails, so it can be retried | `vendor/bin/pest tests/Feature/IdempotencyTest.php` | Expected response status code [422] but received 404. |
| IdempotencyTest: keeps keys apart per user | `vendor/bin/pest tests/Feature/IdempotencyTest.php` | Expected response status code [201] but received 404. |
| IdempotencyTest: keeps a key for 24 hours | `vendor/bin/pest tests/Feature/IdempotencyTest.php` | Expected response status code [201] but received 404. |
| IdempotencyTest: prunes keys older than 24 hours | `vendor/bin/pest tests/Feature/IdempotencyTest.php` | Expected response status code [201] but received 404. |
| SeedTest: seeds a customer and two pros, all on the Patchwell brand | `vendor/bin/pest tests/Feature/SeedTest.php` | Failed asserting that two arrays are identical. |
| SeedTest: seeds Morgan's visits with Dana in rows 1, 2, 12 and 13, dated from today | `vendor/bin/pest tests/Feature/SeedTest.php` | No query results for model [App\Models\User]. |
| SeedTest: puts Morgan's property in America/Mexico_City | `vendor/bin/pest tests/Feature/SeedTest.php` | Failed asserting that two arrays are identical. |
| CorsTest: answers a preflight from the web app | `vendor/bin/pest tests/Feature/CorsTest.php`, with `paths` in `config/cors.php` set to `[]` on purpose, then restored. It passed on the first run: the framework's default already answers CORS | Expected response status code [204] but received 200. |
| CorsTest: lets the browser read Retry-After and Idempotent-Replayed, even on an error | same, with `exposed_headers` set to `[]` on purpose, then restored | Header [Access-Control-Expose-Headers] not present on response. |

## Broken on purpose after the code passed

These tests first failed only because the route did not exist (404 above, or passed because every path was 404). Each was then seen failing for its own reason by breaking one line, confirming the file changed, and restoring it.

| Test | Line broken | Failure |
| --- | --- | --- |
| VisitAccessTest: someone else's visit gives the same 404 as a missing one (customer, pro) | `VisitPolicy::view` returns `Response::allow()` | Expected response status code [404] but received 200. |
| VisitAccessTest: stops showing a visit to a pro who is no longer its pro | same | Expected response status code [404] but received 200. |
| VisitAccessTest: 404 when a customer asks for a person on someone else's visit | same | Expected response status code [404] but received 201. |
| ShowVisitTest: row 2 cutoff and row 12 date passed, in the property's zone | `VisitActions::zone()` returns `'UTC'` | Failed asserting that two arrays are identical. |
| ShowVisitTest: row 2 cutoff at exactly 10:00 two days before | `greaterThanOrEqualTo($cutoff)` changed to `greaterThan` | Failed asserting that two arrays are identical. |
| IdempotencyTest: leaves no key behind when the request fails | a failed response is returned instead of rolled back | Failed asserting that table [idempotency_keys] matches expected entries count of 0. Entries found: 1. |
| IdempotencyTest: 422 idempotency_key_reused for the same key with another body | fingerprint check removed | Expected response status code [422] but received 201. |
| IdempotencyTest: keeps a key for 24 hours | expired keys never deleted | Expected response status code [201] but received 422. |
| IdempotencyTest: keeps keys apart per user | lookup without the user | Expected response status code [201] but received 422. |
| IdempotencyTest: replays the saved response for a retry with the same key | `Idempotent-Replayed` header removed | Header [Idempotent-Replayed] not present on response. |

## Review fixes

New or changed tests, each run before the code changed (or with the code broken on purpose where noted).

| Test | Command | Failure before the fix |
| --- | --- | --- |
| ErrorsTest: answers 500 server_error for an unexpected failure, without its message (new) | `vendor/bin/pest tests/Feature/ErrorsTest.php` | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| ErrorsTest: answers server_error for any other 5xx (new, `abort(502)`) | same | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| ErrorsTest: answers bad_request for a 4xx without a code of its own (new, `abort(400)` and `abort(418)`) | same | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| HandoffTest: keeps neither the handoff nor the key when the event cannot be written (now also asserts `server_error`) | `vendor/bin/pest tests/Feature/Visits/HandoffTest.php`, with the fallback for non-HTTP exceptions removed on purpose, then restored | Header [Content-Type] was found, but value [application/json] does not match [application/problem+json]. |
| HandoffTest: writes the handoff and its event in one transaction of its own (new, calls `RequestPerson` directly) | same file, with the Action's `DB::transaction` removed on purpose, then restored. It passed before, as the transaction already existed | Failed asserting that table [handoffs] matches expected entries count of 0. Entries found: 1. |
| TokenTest: allows 5 sign-ins a minute per person and address (changed: a 6th sign-in as Dana) | `vendor/bin/pest tests/Feature/Auth/TokenTest.php` | Expected response status code [201] but received 429. |
| ShowVisitTest: tells the customer nobody came (row 12, changed: `blocked_actions` is `[]`) | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php` | Failed asserting that two arrays are identical. |
| VisitActionsTest: row 12, customer (changed: no blocked action) | `vendor/bin/pest tests/Unit/VisitActionsTest.php` | Failed asserting that two arrays are identical. |
| SchemaTest: stores when a handoff was made, and nothing about updates (new) | `vendor/bin/pest tests/Feature/SchemaTest.php` | Failed asserting that true is false. |
| SeedTest: Morgan's visits in rows 1, 2, 12 and 13 (changed: upcoming first, no blocked action in row 12) | `vendor/bin/pest tests/Feature/SeedTest.php` | Failed asserting that two arrays are identical. |
| ListVisitsTest: upcoming visits by date, then the rest newest first (changed) | `vendor/bin/pest tests/Feature/Visits/ListVisitsTest.php` | Failed asserting that two arrays are identical. |
| ListVisitsTest: counts today in each visit's own property zone (new) | same; also seen failing with today computed in UTC on purpose, then restored | Failed asserting that two arrays are identical. |
| ListVisitsTest: pages 20 at a time when the page ends inside a day of upcoming visits (new) | same | Failed asserting that two arrays are identical: pages of [20, 0] instead of [20, 1]. The old cursor skipped the rest of the day |
| ListVisitsTest: pages 20 at a time when the page ends inside a day of past visits (new) | same | Failed asserting that two arrays are identical. |
| ListVisitsTest: pages across the change from upcoming to past visits (new) | same | Failed asserting that two arrays are identical. |
| ListVisitsTest: pages on when the first page ends exactly with the last upcoming visit (new) | same | Failed asserting that two arrays are identical. |
| ListVisitsTest: refuses a cursor it did not make (new) | same | Expected response status code [422] but received 200. |

## Status label (the owner's answer to the review's open question)

| Test | Command | Failure before the code |
| --- | --- | --- |
| ShowVisitTest: labels the status in words, so the app writes none (new, 4 cases) | `vendor/bin/pest tests/Feature/Visits/ShowVisitTest.php --filter="labels the status"` | Failed asserting that null is identical to 'Confirmed' (and 'Looking for a pro', 'Completed', 'Cancelled') |
| ShowVisitTest: shows the customer a scheduled visit with labels written by the server (changed: the exact shape now has `status_label`) | `scripts/gate.sh api` | failed after the code, before the test was updated: the exact JSON had an extra `status_label` |
