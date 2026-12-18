# API evidence for #15 (PR A)

Branch `feat/15-move-api` at `dfbf220`, run on 2026-12-18T03:41:33Z (`America/Mexico_City` is the seeded property's zone, where it was still December 17). Seeded with `php artisan migrate:fresh --seed`, served with `php artisan serve --port=8015` on SQLite (port 8000 was taken by another session's server). Tokens come from the real `POST /auth/token`. Each body below is a `jq` summary of the real response, not the whole body. Dana's booked days and the events were read with `artisan tinker` between the calls. The script was kept outside the repo.

The server ran with `PATCHWELL_CUSTOMER_MOVE=true` in its `.env`. After this run, the review changed two things: the switch now ships off by default until the app's picker (e1eb17e), and the move takes its days before the visit (71b3d25). The second changes only the order of two updates inside the transaction; the calls below were not run again after it, and the Pest and race runs on the final commit are in `review.md`.

| Criterion | Result | Calls |
| --- | --- | --- |
| 1. "Change the date" lists the pro's days with room, tomorrow or later, never the current date, with labels | pass: 12 days from tomorrow, without the visit's date (23) or the day seeded full (26), each with `label` and `parts` | 1.1 to 1.5 |
| 2. The move: the new day taken only with room, the old day released, the visit moved, the window a single day, the moved visit returned | pass: 23 released, 27 booked, window "Dec 27", version 2, `last_move` by the customer, one `Visit Moved` with `initiated_by: customer`, `inside_window: false`, `via: buttons`. The same key replays | 2.1 to 2.5 |
| 3. The pro sees the old and new dates and that the customer changed it | pass: Dana's view has `last_move` from Wednesday, December 23 to Sunday, December 27, `by: customer`, and Morgan's first name; 23 is free on her side | 3.1 |
| 4. A day that filled up after the list loaded: 409 `option_unavailable`, nothing changes | pass: 28 filled on the server after the list loaded; the tap is 409 with the visit still on 27, no counter changed and still one event | 4.1 to 4.4 |
| 5. Less than 48 hours before 10:00: greyed with the API's reason, and 409 `visit_not_movable` | pass: row 2 has `change_date` blocked with `past_cutoff` and its label; both endpoints answer 409 `visit_not_movable` | 5.1 to 5.3 |
| 6. With an open proposal, only its dates; any other day is 409 `option_unavailable` | pass: the list is the proposal's two `po_` dates; a `pd_` day is 409 with the proposal still pending. A `po_` id through `move` accepts the proposal | 6.1 to 6.4 |
| 7. Two customers on the last place, on PostgreSQL: one wins, `booked` never passes `capacity` | pass in `tests/Race/MoveRaceTest.php` on the local PostgreSQL 15 (below), seen failing with `booked < capacity` removed (`tests-seen-failing-api.md`) | Race run |

Also seen: no token 401, another pro 404, the visit's pro 403 `wrong_role` (#17 opens it), no key 400, no `option_id` 422, a made-up id and the visit's own date 409 `option_unavailable`.

Not run on the server, covered by Pest only: the `customer-move` switch turned off (`MoveVisitTest`, `VisitActionsTest`), a server failure during the move leaving everything as it was, and a late proposal waiting for #18 (409 `visit_not_movable`).

Race tests on the local PostgreSQL 15 (`vendor/bin/pest tests/Race/MoveRaceTest.php`, same commit): two customers on the last place, and a move against the pro's proposal with each side raising the version first.

    {"tool":"pest","result":"passed","tests":3,"passed":3,"assertions":36,"duration_ms":7598}

Pest, same commit: on SQLite 240 tests, 232 passed and 8 race tests skipped; on PostgreSQL 240 tests, 239 passed and 1 SQLite-only skip. The gate: `GATE GREEN`.

## Calls

Tokens through POST /auth/token: Morgan 1|kKbf…, Dana 2|Mo6E…, Kai 3|8GWA…
Run at 2026-12-18T03:41:33Z. Today in Mexico City: 2026-12-17. Row 1 visit 01ma3kssedjerprgqngrwc9k9t on 2026-12-23 (window to 2026-12-24), row 2 visit 01ma3kssee7t7d8b3wr869mzyx on 2026-12-18, row 5 visit 01ma3ksseh233wb49kjpq5xdnx on 2026-12-22. Dana's 2026-12-26 is seeded full.

Dana's booked days before: ["2026-12-18=1\/3","2026-12-22=1\/3","2026-12-23=1\/3","2026-12-24=1\/3","2026-12-25=1\/3","2026-12-26=3\/3"]

### 1. The open days
#### 1.1 Row 1 lists change_date
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":"Wednesday, December 23","window":"Dec 23 to 24","allowed_actions":["change_date","request_person"],"blocked_actions":[],"last_move":null}

#### 1.2 GET move-options: Dana's days with room, tomorrow or later, never 2026-12-23 nor the full 2026-12-26
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"count":12,"dates":["2026-12-18","2026-12-19","2026-12-20","2026-12-21","2026-12-22","2026-12-24","2026-12-25","2026-12-27","2026-12-28","2026-12-29","2026-12-30","2026-12-31"],"first":{"id":"pd_01ma3kssejsn99q67b6xrtth7v","date":"2026-12-18","label":"Friday, December 18","parts":{"weekday":"Fri","day":"18","month":"December"},"inside_window":false}}

Today 2026-12-17 in the list: 0; 2026-12-23 in the list: 0; 2026-12-26 in the list: 0.

#### 1.3 No token: 401
    HTTP/1.1 401 Unauthorized
    Content-Type: application/problem+json
    {"code":"unauthenticated"}

#### 1.4 Kai, another pro: 404 as for a missing visit
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    {"code":"not_found"}

#### 1.5 Dana, the visit's pro: 403 wrong_role until #17
    HTTP/1.1 403 Forbidden
    Content-Type: application/problem+json
    {"code":"wrong_role"}

### 2. The move
#### 2.1 POST move to 2026-12-27, outside the old window
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":"Sunday, December 27","window":"Dec 27","allowed_actions":["change_date","request_person"],"blocked_actions":[],"last_move":{"from":"Wednesday, December 23","to":"Sunday, December 27","by":"customer","reason":null}}

#### 2.2 The same key again: the saved response, replayed
    HTTP/1.1 200 OK
    Content-Type: application/json
    Idempotent-Replayed: true
    {"date":"Sunday, December 27"}

Dana's booked days after the move: ["2026-12-18=1\/3","2026-12-22=1\/3","2026-12-24=1\/3","2026-12-25=1\/3","2026-12-26=3\/3","2026-12-27=1\/3"]

Visit Moved events: [{"brand":"patchwell","properties":{"visit_id":"01ma3kssedjerprgqngrwc9k9t","original_date":"2026-12-27","from":"2026-12-23","to":"2026-12-27","initiated_by":"customer","inside_window":false,"reason":null,"via":"buttons"}}]

Stored visit: {"version":2,"original_date":"2026-12-27","window":["2026-12-27","2026-12-27"]}

#### 2.3 No Idempotency-Key: 400
    HTTP/1.1 400 Bad Request
    Content-Type: application/problem+json
    {"code":"idempotency_key_required"}

#### 2.4 No option_id: 422
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    {"code":"validation_failed","errors":{"option_id":["The option id field is required."]}}

#### 2.5 Dana tries to move it: 403
    HTTP/1.1 403 Forbidden
    Content-Type: application/problem+json
    {"code":"wrong_role"}

### 3. What the pro sees
#### 3.1 Dana opens the moved visit
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":"Sunday, December 27","customer":{"name":"Morgan","first_name":"Morgan"},"last_move":{"from":"Wednesday, December 23","to":"Sunday, December 27","by":"customer"}}

### 4. A day that filled up after the list loaded
#### 4.1 Morgan loads the list again
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"count":12,"dates":["2026-12-18","2026-12-19","2026-12-20","2026-12-21","2026-12-22","2026-12-23","2026-12-24","2026-12-25","2026-12-28","2026-12-29","2026-12-30","2026-12-31"],"first":{"id":"pd_01ma3kssejsn99q67b6xrtth7v","date":"2026-12-18","label":"Friday, December 18","parts":{"weekday":"Fri","day":"18","month":"December"},"inside_window":false}}

Then 2026-12-28 fills up on the server (booked set to capacity with tinker). Dana's booked days: ["2026-12-18=1\/3","2026-12-22=1\/3","2026-12-24=1\/3","2026-12-25=1\/3","2026-12-26=3\/3","2026-12-27=1\/3","2026-12-28=3\/3"]

#### 4.2 Morgan taps 2026-12-28: 409 option_unavailable, with the visit as it is
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"option_unavailable","title":"That day is not available.","visit":{"date":"Sunday, December 27","last_move_to":"Sunday, December 27"}}

Dana's booked days after the 409: ["2026-12-18=1\/3","2026-12-22=1\/3","2026-12-24=1\/3","2026-12-25=1\/3","2026-12-26=3\/3","2026-12-27=1\/3","2026-12-28=3\/3"]. Visit Moved events: 1.

#### 4.3 A made-up id: 409 option_unavailable
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"option_unavailable"}

#### 4.4 The visit's own date, 2026-12-27: 409 option_unavailable
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"option_unavailable"}

### 5. Past the cutoff
#### 5.1 Row 2 (2026-12-18): change_date greyed with the API's reason
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":"Friday, December 18","window":"Dec 18","allowed_actions":["request_person"],"blocked_actions":[{"action":"change_date","code":"past_cutoff","label":"Changes closed on Wednesday, December 16 at 10:00 am, two days before the visit. A person can still help."}],"last_move":null}

#### 5.2 GET move-options: 409 visit_not_movable
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"visit_not_movable","title":"This visit can no longer be changed."}

#### 5.3 POST move anyway: 409 visit_not_movable, nothing changes
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"visit_not_movable","visit":{"date":"Friday, December 18"}}

### 6. An open proposal
#### 6.1 Row 5: change_date blocked with proposal_open
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":"Tuesday, December 22","window":"Dec 22","allowed_actions":["accept_proposal","decline_proposal","request_person"],"blocked_actions":[{"action":"change_date","code":"proposal_open","label":"Answer Dana’s dates first"}],"last_move":null}

#### 6.2 GET move-options: only the proposal's two dates, as po_ ids
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"dates":["2026-12-24","2026-12-25"],"ids":["po_","po_"],"inside_window":[false,false]}

#### 6.3 POST move to another day, 2026-12-29: 409 option_unavailable
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"option_unavailable","visit":{"date":"Tuesday, December 22","proposal":"pending"}}

#### 6.4 POST move with the proposal's first po_ id: the proposal is accepted
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":"Thursday, December 24","proposal":"accepted","last_move":{"from":"Tuesday, December 22","by":"customer","reason":"equipment"}}

Dana's booked days at the end: ["2026-12-18=1\/3","2026-12-24=1\/3","2026-12-26=3\/3","2026-12-27=1\/3","2026-12-28=3\/3"]
