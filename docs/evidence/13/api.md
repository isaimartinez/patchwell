# API evidence for #13 (PR A)

Branch `feat/13-customer-answers` at `cdccd3e`, run on 2026-12-18T00:25:31Z (`America/Mexico_City` is the seeded property's zone). Each of the three parts starts from `php artisan migrate:fresh --seed` and `php artisan serve` on port 8000, on SQLite. The script is `verify-13.sh`; each body below is a summary by `jq` of the real response (labels, actions, notice, proposal and the move), not the whole body. Dana's booked days come from `pro_days`, read with `artisan tinker` after the calls.

| Criterion | Result | Calls |
| --- | --- | --- |
| 1. Open proposal: reason and note, one to three dates, deadline and the no-answer line; `change_date` blocked with `proposal_open`; "Waiting for you" / "Waiting for Morgan" | pass | 1.1 to 1.3 |
| 2. Accept: the visit moves, version raised, the picked day stays booked, the other held days and the old day are released, the events in the same transaction | pass. The original day (22) and the other offer (25) are released; 24 stays booked. Events: `Reschedule Accepted` and `Visit Moved` | 2.1 to 2.4 |
| 3. Decline: same date, no pro, `needs_pro`, every held day and the pro's own day released, the pro loses the visit | pass. After the decline Dana keeps only her other visits (18 and 23). The second tap of the sheet is the app's part | 3.1 to 3.3 |
| 4. Closed first: 409 `proposal_closed` with the current visit; past `expires_at` the API refuses before #18 marks it | pass for accepted (4.5, 4.6) and past the deadline (4.7 to 4.9). Withdrawn needs #17's endpoint: covered by Pest only | 4.1 to 4.9 |
| 5. Accept against decline, two accepts, on PostgreSQL: one wins, the other 409 | pass in `tests/Race/ProposalRaceTest.php` on the local PostgreSQL 15 (below), seen failing with the status guard removed (`tests-seen-failing-api.md`) | Race run |
| 6. A retry while the first request runs waits and replays | PR C | — |
| 7. The server fails during a change: nothing changes | Pest only (`AcceptProposalTest` and `DeclineProposalTest`, "keeps everything as it was when the server fails during the change"). Not caused on the running server: unverified there | — |
| 8. The flag off after the proposal: it can still be answered | pass: the decline part ran with `PATCHWELL_RESCHEDULE_HANDSHAKE=false` | 3.1 |
| 9. The seed has one visit with an open proposal made by `ProposeDates`, its days held | pass: the 22 visit, offers 24 and 25 held (Dana's days before), `Reschedule Proposed` written by the Action | 1.1, events |

Also seen: replay with `Idempotent-Replayed: true` (2.2), the same key with another body is 422 `idempotency_key_reused` (2.3), no key is 400 (4.3), an option of no proposal is 422 (4.4), the pro is 403 `wrong_role` (4.1) and another customer gets 404 (4.2).

A late proposal (4.7) still says `pending` until #18 marks it expired, but it lists neither answer and has no `answer_needed` notice; its two offered days stay held until then. The app decides from `allowed_actions`, not from the status.

Race tests on the local PostgreSQL 15 (`vendor/bin/pest tests/Race`, same commit), three races plus the two request-retry tests:

    {"tool":"pest","result":"passed","tests":5,"passed":5,"assertions":35,"duration_ms":8682}

Pest on SQLite (the gate) and on PostgreSQL, same commit: 180 tests, 179 passed and 1 SQLite-only skip on PostgreSQL; the gate line was `GATE GREEN (only: api)`.

## Calls

### Part: accept

phase accept at 2026-12-18T00:25:34Z, visit 01ma38mbsz3r2mrksfyd25eyag, proposal 01ma38mbtp2sabz5nrmmjby4be
Dana's booked days before: ["2026-12-18=1\/3","2026-12-22=1\/3","2026-12-23=1\/3","2026-12-24=1\/3","2026-12-25=1\/3"]

#### 1.1 Morgan's list: the visit waiting for an answer
    HTTP/1.1 200 OK
    [{"date":"Friday, December 18","status_label":"Confirmed","notice":null},{"date":"Tuesday, December 22","status_label":"Confirmed","notice":{"code":"answer_needed","label":"Waiting for you"}},{"date":"Wednesday, December 23","status_label":"Confirmed","notice":null},{"date":"Monday, December 14","status_label":"Confirmed","notice":{"code":"date_passed","label":"Nobody came on Monday, December 14"}},{"date":"Friday, December 11","status_label":"Cancelled","notice":{"code":"cancelled","label":"This visit was cancelled"}},{"date":"Monday, December 7","status_label":"Completed","notice":{"code":"completed","label":"Completed on Monday, December 7"}}]

#### 1.2 Morgan opens it (row 5)
    HTTP/1.1 200 OK
    {"status":"scheduled","status_label":"Confirmed","date":"Tuesday, December 22","pro":"Dana","customer":null,"notice":{"code":"answer_needed","label":"Waiting for you"},"allowed_actions":["accept_proposal","decline_proposal","request_person"],"blocked_actions":[{"action":"change_date","code":"proposal_open","label":"Answer Dana’s dates first"}],"last_move":null,"proposal":{"status":"pending","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Friday, December 18, 6:25 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}

#### 1.3 Dana opens it
    HTTP/1.1 200 OK
    {"status":"scheduled","status_label":"Confirmed","date":"Tuesday, December 22","pro":null,"customer":"Morgan","notice":{"code":"answer_needed","label":"Waiting for Morgan"},"allowed_actions":[],"blocked_actions":[],"last_move":null,"proposal":{"status":"pending","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Friday, December 18, 6:25 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}

#### 4.1 Dana tries to accept: wrong role
    HTTP/1.1 403 Forbidden
    {"status":403,"code":"wrong_role","title":"This is not available to you.","errors":null,"visit":null}

#### 4.2 Kai tries to accept someone else's proposal
    HTTP/1.1 404 Not Found
    {"status":404,"code":"not_found","title":"Not found.","errors":null,"visit":null}

#### 4.3 accept with no key
    HTTP/1.1 400 Bad Request
    {"status":400,"code":"idempotency_key_required","title":"The Idempotency-Key header is required.","errors":null,"visit":null}

#### 4.4 accept with an option of no proposal
    HTTP/1.1 422 Unprocessable Content
    {"status":422,"code":"validation_failed","title":"Some of the data is not valid.","errors":{"option_id":["Pick one of the dates offered."]},"visit":null}

#### 2.1 Morgan accepts the first date
    HTTP/1.1 200 OK
    {"status":"scheduled","status_label":"Confirmed","date":"Thursday, December 24","pro":"Dana","customer":null,"notice":null,"allowed_actions":["request_person"],"blocked_actions":[],"last_move":{"from":"Tuesday, December 22","to":"Thursday, December 24","by":"customer","reason":"equipment"},"proposal":{"status":"accepted","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Friday, December 18, 6:25 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}

Dana's booked days after the accept: ["2026-12-18=1\/3","2026-12-23=1\/3","2026-12-24=1\/3"]

#### 2.2 the same request again: saved answer
    HTTP/1.1 200 OK
    Idempotent-Replayed: true
    {"status":"scheduled","status_label":"Confirmed","date":"Thursday, December 24","pro":"Dana","customer":null,"notice":null,"allowed_actions":["request_person"],"blocked_actions":[],"last_move":{"from":"Tuesday, December 22","to":"Thursday, December 24","by":"customer","reason":"equipment"},"proposal":{"status":"accepted","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Friday, December 18, 6:25 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}

#### 2.3 the same key with another date
    HTTP/1.1 422 Unprocessable Content
    {"status":422,"code":"idempotency_key_reused","title":"This Idempotency-Key was already used for a different request.","errors":null,"visit":null}

#### 4.5 a new tap on the other date: the proposal is closed
    HTTP/1.1 409 Conflict
    {"status":409,"code":"proposal_closed","title":"These dates are closed, so nothing moved.","errors":null,"visit":{"status":"scheduled","status_label":"Confirmed","date":"Thursday, December 24","pro":"Dana","customer":null,"notice":null,"allowed_actions":["request_person"],"blocked_actions":[],"last_move":{"from":"Tuesday, December 22","to":"Thursday, December 24","by":"customer","reason":"equipment"},"proposal":{"status":"accepted","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Friday, December 18, 6:25 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}}

#### 4.6 decline after the accept
    HTTP/1.1 409 Conflict
    {"status":409,"code":"proposal_closed","title":"These dates are closed, so nothing moved.","errors":null,"visit":{"status":"scheduled","status_label":"Confirmed","date":"Thursday, December 24","pro":"Dana","customer":null,"notice":null,"allowed_actions":["request_person"],"blocked_actions":[],"last_move":{"from":"Tuesday, December 22","to":"Thursday, December 24","by":"customer","reason":"equipment"},"proposal":{"status":"accepted","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Friday, December 18, 6:25 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}}

#### 2.4 the visit afterwards (row 6)
    HTTP/1.1 200 OK
    {"status":"scheduled","status_label":"Confirmed","date":"Thursday, December 24","pro":"Dana","customer":null,"notice":null,"allowed_actions":["request_person"],"blocked_actions":[],"last_move":{"from":"Tuesday, December 22","to":"Thursday, December 24","by":"customer","reason":"equipment"},"proposal":{"status":"accepted","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Friday, December 18, 6:25 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}

#### events
    [["Reschedule Proposed","patchwell",{"visit_id":"01ma38mbsz3r2mrksfyd25eyag","original_date":"2026-12-22","reason":"equipment","options_count":2,"hours_to_visit":111}],["Reschedule Accepted","patchwell",{"visit_id":"01ma38mbsz3r2mrksfyd25eyag","new_date":"2026-12-24","minutes_to_answer":0,"via":"buttons"}],["Visit Moved","patchwell",{"visit_id":"01ma38mbsz3r2mrksfyd25eyag","original_date":"2026-12-22","from":"2026-12-22","to":"2026-12-24","initiated_by":"customer","inside_window":false,"reason":"equipment","via":"buttons"}]]


### Part: decline

phase decline at 2026-12-18T00:25:38Z, visit 01ma38mfd4rbp09171wh7f0yfk, proposal 01ma38mfg69w61stvw9j85c3yp
Dana's booked days before: ["2026-12-18=1\/3","2026-12-22=1\/3","2026-12-23=1\/3","2026-12-24=1\/3","2026-12-25=1\/3"]

#### 3.1 Morgan declines (flag off for everyone: false)
    HTTP/1.1 200 OK
    {"status":"needs_pro","status_label":"Looking for a pro","date":"Tuesday, December 22","pro":null,"customer":null,"notice":{"code":"looking_for_pro","label":"You asked for another pro. Tuesday, December 22 stays booked while we look for one."},"allowed_actions":["request_person"],"blocked_actions":[{"action":"change_date","code":"looking_for_pro","label":"We’re looking for another pro. You can change the date once one takes the visit."}],"last_move":null,"proposal":{"status":"declined","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Friday, December 18, 6:25 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}

Dana's booked days after the decline: ["2026-12-18=1\/3","2026-12-23=1\/3"]

#### 3.2 the visit afterwards (row 7)
    HTTP/1.1 200 OK
    {"status":"needs_pro","status_label":"Looking for a pro","date":"Tuesday, December 22","pro":null,"customer":null,"notice":{"code":"looking_for_pro","label":"You asked for another pro. Tuesday, December 22 stays booked while we look for one."},"allowed_actions":["request_person"],"blocked_actions":[{"action":"change_date","code":"looking_for_pro","label":"We’re looking for another pro. You can change the date once one takes the visit."}],"last_move":null,"proposal":{"status":"declined","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Friday, December 18, 6:25 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}

#### 3.3 Dana can no longer read it
    HTTP/1.1 404 Not Found
    {"status":404,"code":"not_found","title":"Not found.","errors":null,"visit":null}

#### events
    [["Reschedule Proposed","patchwell",{"visit_id":"01ma38mfd4rbp09171wh7f0yfk","original_date":"2026-12-22","reason":"equipment","options_count":2,"hours_to_visit":111}],["Reschedule Declined","patchwell",{"visit_id":"01ma38mfd4rbp09171wh7f0yfk","minutes_open":0}]]


### Part: late

phase late at 2026-12-18T00:25:41Z, visit 01ma38mjxdx7dr3wn13zprtyzk, proposal 01ma38mjy40senskkgsqf18a0t
Dana's booked days before: ["2026-12-18=1\/3","2026-12-22=1\/3","2026-12-23=1\/3","2026-12-24=1\/3","2026-12-25=1\/3"]

deadline moved one minute into the past
#### 4.7 the visit once the deadline passed
    HTTP/1.1 200 OK
    {"status":"scheduled","status_label":"Confirmed","date":"Tuesday, December 22","pro":"Dana","customer":null,"notice":null,"allowed_actions":["request_person"],"blocked_actions":[],"last_move":null,"proposal":{"status":"pending","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Thursday, December 17, 6:24 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}

#### 4.8 accept after the deadline
    HTTP/1.1 409 Conflict
    {"status":409,"code":"proposal_closed","title":"These dates are closed, so nothing moved.","errors":null,"visit":{"status":"scheduled","status_label":"Confirmed","date":"Tuesday, December 22","pro":"Dana","customer":null,"notice":null,"allowed_actions":["request_person"],"blocked_actions":[],"last_move":null,"proposal":{"status":"pending","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Thursday, December 17, 6:24 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}}

#### 4.9 decline after the deadline
    HTTP/1.1 409 Conflict
    {"status":409,"code":"proposal_closed","title":"These dates are closed, so nothing moved.","errors":null,"visit":{"status":"scheduled","status_label":"Confirmed","date":"Tuesday, December 22","pro":"Dana","customer":null,"notice":null,"allowed_actions":["request_person"],"blocked_actions":[],"last_move":null,"proposal":{"status":"pending","title":"Dana can’t make Tuesday, December 22","expires_label":"Answer by Thursday, December 17, 6:24 pm.","options":[{"label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},{"label":"Friday, December 25","parts":{"weekday":"Fri","day":"25","month":"December"}}]}}}

Dana's booked days after both: ["2026-12-18=1\/3","2026-12-22=1\/3","2026-12-23=1\/3","2026-12-24=1\/3","2026-12-25=1\/3"]
