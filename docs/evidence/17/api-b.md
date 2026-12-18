# API evidence for #17, PR B

Branch `feat/17-pro-proposals-api` at `779dce0`, run on Fri Dec 18 16:49 to 16:55 CST 2026 (22:49 to 22:55 UTC). Seeded with `migrate:fresh --seed` from `.env.example` copied to a local `.env` (not committed), SQLite, `QUEUE_CONNECTION=database`. After each change that notifies someone, `php artisan queue:work --stop-when-empty` ran before `GET /notifications`.

**The code moved during the run.** Every HTTP call below ran between 16:49:39 and 16:51:34 CST (server log), with the worktree clean at `779dce0`. From 16:52:10, uncommitted edits appeared in the worktree from another session, later committed as `fabfa9d` ("pro_kept_date waits for pro-move, and a closed proposal offers no withdraw") and `19e7c3e`. So the Pest lines below come from a clean export of `779dce0` (`git archive` into a scratch folder, with a copy of `vendor`), not from the worktree. Call 6.3 shows the pro's labels on a withdrawn proposal and the notice before `fabfa9d` changed them; they are **unverified on `fabfa9d` and later**.

**The server.** `php artisan serve --port=8000 --no-reload` with `PATCHWELL_PRO_MOVE=true`, except in 9.1 to 9.6 (also `PATCHWELL_RESCHEDULE_HANDSHAKE=false`) and 9.7 to 9.9 (neither variable, so `pro-move` is off).

Seeded visits used. Today is 2026-12-18 in `America/Mexico_City`.

| Row | Id | Date | Window |
| --- | --- | --- | --- |
| 1 | `01ma5nh3hrvgm84z1cykrxzaey` | Dec 24 | Dec 24 to 25 |
| 2 | `01ma5nh3hss1q3s1kpskjemyty` | Dec 19 | Dec 19 |
| 5 | `01ma5nh3hwzwt4apen78syw1s9` | Dec 23 | Dec 23, proposal `01ma5nh3jttrnw032s2mf5wc7b` open |
| 11 | `01ma5nh3hwzwt4apen78syw1sa` | Dec 28 | Dec 28 to 30, two withdrawn proposals |

Dana's days on row 1, from her `move-options`: Dec 25 `pd_01ma5nh3j268bktee3k6ffp0kv` (inside), Dec 26 `pd_01ma5nh3j3c0tdqejyqc0d28h5`, Dec 28 `pd_01ma5nh3j4cethxpjt7gzbc0w3`, Dec 29 `…w4`, Dec 30 `pd_01ma5nh3j5pkwzbvsqz0fn10dx` (outside).

Tokens came from `POST /auth/token` with `{"email":"<user>@patchwell.test","brand":"patchwell"}` → 201: Morgan `4|hPUK…`, Dana `5|CQRd…`, Kai `6|gqVY…`. Below, `$C`, `$D` and `$K` are their tokens. Every POST sends `Accept: application/json`, `Content-Type: application/json` and a fresh `Idempotency-Key` UUID unless noted. Database reads were read-only (`sqlite3 -readonly`).

| Criterion | Result | Calls |
| --- | --- | --- |
| 2. 422 `validation_failed` with `errors` on `POST /proposals` (B's part) | pass | 2.1–2.7 |
| 4. Offer two days outside the window → 201, labels, deadline, days held, actions, customer's view, notice, event; an inside day → 409 | pass | 4.1–4.7 |
| 5. Deadline per rule 7 | pass: the live deadline matches rule 7 (4.3). The four rows of the table need a frozen clock, so Pest proves them, not curl (5.1) | 4.3, 5.1 |
| 6. Withdraw | pass on `779dce0`. The pro's labels on a withdrawn proposal changed later in `fabfa9d`, and pass on `5ddefa4` (see "Recheck") | 6.1–6.7, Recheck |
| 7. `proposal_already_open`, limit after two proposals, moving inside still works, row 11 | pass | 7.1–7.8 |
| 8. Races on PostgreSQL 15 | pass, 16 of 16 | 8.1 |
| 9. Handshake off; pro-move off | pass | 9.1–9.9 |
| Idempotency: replay, reused key, missing key | pass | I.1–I.3 |

## 2. Validation on `POST /visits/{visit}/proposals`

All on row 1 as Dana, `Dec 26` = `pd_01ma5nh3j3c0tdqejyqc0d28h5`. Each answered `HTTP/1.1 422 Unprocessable Content`, `Content-Type: application/problem+json`, and created no proposal (count stayed 0).

    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma5nh3hrvgm84z1cykrxzaey/proposals -H "Authorization: Bearer $D" -H 'Idempotency-Key: <uuid>' -d '<body>'

| Call | Body | `code`, `errors` |
| --- | --- | --- |
| 2.1 | `{"option_ids":[Dec 26],"reason":"weather","note":"x"×281}` | `validation_failed`, `{"note":["The note field must not be greater than 280 characters."]}` |
| 2.2 | `{"option_ids":[Dec 26],"reason":"other"}` | `validation_failed`, `{"note":["The note field is required."]}` |
| 2.3 | `{"option_ids":[],"reason":"weather"}` | `validation_failed`, `{"option_ids":["The option ids field is required."]}` |
| 2.4 | four ids (Dec 26, 28, 29, 30) | `validation_failed`, `{"option_ids":["The option ids field must not have more than 3 items."]}` |
| 2.5 | `[Dec 26, Dec 26]` | `validation_failed`, `{"option_ids.0":["… has a duplicate value."],"option_ids.1":["… has a duplicate value."]}` |
| 2.6 | no `reason` | `validation_failed`, `{"reason":["The reason field is required."]}` |
| 2.7 | `"reason":"tired"` | `validation_failed`, `{"reason":["The selected reason is invalid."]}` |

## 4. Offering two dates outside the window

### 4.1 A day inside the window in a proposal → 409 `option_unavailable`
    POST /visits/01ma5nh3hrvgm84z1cykrxzaey/proposals  {"option_ids":[Dec 26, Dec 25],"reason":"weather"}
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"option_unavailable","title":"That day is not available.","visit":{"scheduled_date":{"date":"2026-12-24"},"proposal":null,
     "allowed_actions":["move_inside_window","propose_dates"]}}   (trimmed)

No proposal was created.

### 4.2 Days before the offer
    pro_days: Dec 25 booked 1, Dec 26 booked 1, Dec 28 booked 1 (capacity 3)
    visits: version 1, pro_tried_at NULL, original_date 2026-12-24

### 4.3 The offer → 201 with the visit (22:50:12 UTC)
    curl -sS -i -X POST …/visits/01ma5nh3hrvgm84z1cykrxzaey/proposals -H "Authorization: Bearer $D" -H 'Idempotency-Key: <K1>' \
      -d '{"option_ids":["pd_…j3c0tdqejyqc0d28h5","pd_…j4cethxpjt7gzbc0w3"],"reason":"weather","note":"Heavy rain is forecast for Thursday."}'
    HTTP/1.1 201 Created
    Content-Type: application/json
    {"data":{"status":"scheduled","scheduled_date":{"date":"2026-12-24","label":"Thursday, December 24"},
     "window":{"start":"2026-12-24","end":"2026-12-25"},"notice":{"code":"answer_needed","label":"Waiting for Morgan"},
     "proposal":{"id":"01ma5njgpwapksbdz45gcs33bd","status":"pending",
       "title":"Dates sent. Thursday, December 24 is still yours.",
       "reason":{"code":"weather","label":"Bad weather"},"note":"Heavy rain is forecast for Thursday.",
       "expires_at":"2026-12-19T22:50:12Z","expires_label":"Morgan has until Saturday, December 19, 4:50 pm.",
       "no_answer_label":"With no answer, this visit goes to another pro.",
       "decline_label":"If Morgan asks for another pro, this visit leaves your list.",
       "withdraw_label":"I can make Thursday, December 24 after all",
       "options":[{"id":"po_01ma5njgpwapksbdz45gcs33be","date":"2026-12-26","label":"Saturday, December 26"},
                  {"id":"po_01ma5njgpxgjw0nmwbtzedx29e","date":"2026-12-28","label":"Monday, December 28"}]},
     "allowed_actions":["withdraw_proposal"],
     "blocked_actions":[{"action":"move_inside_window","code":"proposal_open","label":"Your dates are waiting for Morgan"},
                        {"action":"propose_dates","code":"proposal_open","label":"Your dates are waiting for Morgan"}]}}   (trimmed)

**Deadline per rule 7.** Proposed at 16:50:12 on Friday, December 18 in `America/Mexico_City` (UTC−6). The three candidates: 24 hours later, Saturday Dec 19 16:50:12; 10:00 on the visit day, Thursday Dec 24 10:00; 10:00 on the first offered date, Saturday Dec 26 10:00. The earliest is Dec 19 16:50:12 local = **2026-12-19T22:50:12Z**, which is more than two hours away. Stored `expires_at` is `2026-12-19 22:50:12` (UTC); the answer and the label agree.

### 4.4 Days after the offer
    pro_days: Dec 25 booked 1, Dec 26 booked 2, Dec 28 booked 2
    reschedule_proposals: 01ma5njgpwapksbdz45gcs33bd | pending | missed 2026-12-24 | expires 2026-12-19 22:50:12
    visits: version 2, pro_tried_at 2026-12-18 22:50:12, original_date 2026-12-24, scheduled_date 2026-12-24

### 4.5 `Reschedule Proposed`
    analytics_events: Reschedule Proposed | brand patchwell |
      {"visit_id":"01ma5nh3hrvgm84z1cykrxzaey","original_date":"2026-12-24","reason":"weather","options_count":2,"hours_to_visit":137}

### 4.6 The customer's GET
    curl -sS -i …/visits/01ma5nh3hrvgm84z1cykrxzaey -H "Authorization: Bearer $C"
    HTTP/1.1 200 OK
    {"notice":{"code":"answer_needed","label":"Waiting for you"},
     "proposal":{"status":"pending","title":"Dana can’t make Thursday, December 24","expires_at":"2026-12-19T22:50:12Z",
       "expires_label":"Answer by Saturday, December 19, 4:50 pm.",
       "no_answer_label":"With no answer, Thursday, December 24 stays booked and we look for another pro.",
       "decline_label":"Thursday, December 24 stays booked. Dana leaves this visit and we look for someone else. …",
       "withdraw_label":null,"options":["2026-12-26","2026-12-28"]},
     "allowed_actions":["accept_proposal","decline_proposal","request_person"],
     "blocked_actions":[{"action":"change_date","code":"proposal_open","label":"Answer Dana’s dates first"}]}   (trimmed)

### 4.7 The customer's `dates_offered` notice (after `queue:work`)
    curl -sS -i …/notifications -H "Authorization: Bearer $C"
    HTTP/1.1 200 OK
    {"data":[{"code":"dates_offered","title":"Dana can’t make Thursday, December 24",
      "body":"Pick one of two dates by Saturday, December 19, 4:50 pm.","visit_id":"01ma5nh3hrvgm84z1cykrxzaey",
      "created_at":"2026-12-18T22:50:23Z"}, …], "meta":{"next_cursor":null}}   (trimmed)

One `dates_offered` row for this visit in `notifications`, after the offer and its replay (I.1).

## 5. The deadline

### 5.1 Rule 7's table, by Pest at a frozen clock
The live call (4.3) checks one instant. The four rows of the table need a frozen clock, so they are proved by Pest, not curl:

- `tests/Unit/DeadlineTest.php`, "answers by the earliest of three, never sooner than two hours": the four rows (24 hours after; 10:00 on the first offered date; 10:00 on the visit day; never less than two hours), each in `America/Mexico_City` and `America/New_York`.
- `tests/Feature/Proposals/ProposeDatesEndpointTest.php`, "sets the deadline of rule 7 in the property's zone": the same four rows through `POST /visits/{visit}/proposals`, asserting `expires_at` and `expires_label`, in both zones.

    vendor/bin/pest tests/Unit/DeadlineTest.php tests/Feature/Proposals/ProposeDatesEndpointTest.php --filter "rule 7|earliest of three"
    {"tool":"pest","result":"passed","tests":16,"passed":16,"assertions":40}

(Run on the clean export of `779dce0`.)

## 6. Withdrawing

Proposal `01ma5njgpwapksbdz45gcs33bd` from 4.3.

### 6.1 The customer calls withdraw → 403 `wrong_role`
    curl -sS -i -X POST …/proposals/01ma5njgpwapksbdz45gcs33bd/withdraw -H "Authorization: Bearer $C" -H 'Idempotency-Key: <uuid>' -d '{}'
    HTTP/1.1 403 Forbidden
    Content-Type: application/problem+json
    {"code":"wrong_role","title":"This is not available to you."}

### 6.2 Kai → 404, and no token → 401
    HTTP/1.1 404 Not Found   {"code":"not_found","title":"Not found."}
    HTTP/1.1 401 Unauthorized   Content-Type: application/problem+json

The proposal was still `pending` after both.

### 6.3 The pro withdraws → 200 (22:50:33 UTC)
    curl -sS -i -X POST …/proposals/01ma5njgpwapksbdz45gcs33bd/withdraw -H "Authorization: Bearer $D" -H 'Idempotency-Key: <uuid>' -d '{}'
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"status":"scheduled","scheduled_date":{"date":"2026-12-24","label":"Thursday, December 24"},
     "window":{"start":"2026-12-24","end":"2026-12-25"},
     "notice":{"code":"pro_kept_date","label":"You kept Thursday, December 24. The dates you offered are closed."},
     "last_move":null,"proposal":{"id":"01ma5njgpwapksbdz45gcs33bd","status":"withdrawn","title":"Dates sent. Thursday, December 24 is still yours."},
     "allowed_actions":["move_inside_window","propose_dates"],"blocked_actions":[]}}   (trimmed)

On `779dce0` the withdrawn proposal still carried the pro's "Dates sent. … is still yours." title. `fabfa9d`, committed by another session during this run, changes the title of a closed proposal and sets `withdraw_label` to `null`; that version was not called here (**unverified**).

### 6.4 The database after the withdraw
    reschedule_proposals: withdrawn, closed_at 2026-12-18 22:50:33
    pro_days: Dec 26 booked 1, Dec 28 booked 1        (were 2 and 2: released)
    visits: version 3, scheduled_date 2026-12-24, pro_id 2 (Dana), pro_tried_at 2026-12-18 22:50:12
    analytics_events: Reschedule Withdrawn | brand patchwell | {"visit_id":"01ma5nh3hrvgm84z1cykrxzaey","minutes_open":0}

`minutes_open` is 0: the proposal was open 21 seconds.

### 6.5 Withdraw again → 409 `proposal_closed`
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"proposal_closed","title":"These dates are closed, so nothing moved.","visit":{"proposal":{"status":"withdrawn"}, …}}   (trimmed)

### 6.6 The customer's GET
    HTTP/1.1 200 OK
    {"scheduled_date":{"date":"2026-12-24","label":"Thursday, December 24"},
     "notice":{"code":"pro_kept_date","label":"Dana can make it after all. Thursday, December 24 stands."},
     "proposal":{"status":"withdrawn","title":"Dana can’t make Thursday, December 24"},
     "allowed_actions":["change_date","request_person"]}   (trimmed)

### 6.7 The customer's `pro_kept_date` notification (after `queue:work`)
    HTTP/1.1 200 OK
    {"data":[{"code":"pro_kept_date","title":"Dana can make it after all","body":"Thursday, December 24 stands.",
       "visit_id":"01ma5nh3hrvgm84z1cykrxzaey","created_at":"2026-12-18T22:50:39Z"},
      {"code":"dates_offered","title":"Dana can’t make Thursday, December 24", …}, …]}   (trimmed)

## 7. Limits

### 7.1 A second open proposal → 409 `proposal_already_open` (while 4.3's was pending)
    POST /visits/01ma5nh3hrvgm84z1cykrxzaey/proposals  {"option_ids":[Dec 29],"reason":"weather"}
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"proposal_already_open","title":"This visit already has dates waiting for an answer.","visit":{"proposal":{"id":"01ma5njgpwapksbdz45gcs33bd"}, …}}

Still one proposal on the visit.

### 7.2 The second offer (after 6.3) → 201
    {"option_ids":[Dec 26],"reason":"other","note":"Truck in the shop."}
    HTTP/1.1 201 Created
    {"proposal":{"id":"01ma5nkqfakxsp19g8vzxfv08k","status":"pending","expires_at":"2026-12-19T22:50:52Z","reason":{"code":"other"}},"allowed_actions":["withdraw_proposal"]}

### 7.3 Withdraw the second → 200, `propose_dates` blocked
    HTTP/1.1 200 OK
    {"notice":{"code":"pro_kept_date", …},"proposal":{"status":"withdrawn"},"allowed_actions":["move_inside_window"],
     "blocked_actions":[{"action":"propose_dates","code":"proposal_limit_reached",
       "label":"You’ve offered dates twice for this visit. You can still move it inside Morgan’s window."}]}

### 7.4 A third offer → 409 `proposal_limit_reached`
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"proposal_limit_reached","title":"You already offered dates twice for this visit.","visit":{"blocked_actions":[{"action":"propose_dates","code":"proposal_limit_reached", …}]}}

Two proposals on the visit, both withdrawn; Dec 26 back to booked 1.

### 7.5 `move-options` now lists only the inside day
    HTTP/1.1 200 OK
    [["2026-12-25",true]]

### 7.6 Moving inside the window still works
    POST /visits/01ma5nh3hrvgm84z1cykrxzaey/move  {"option_id":"pd_01ma5nh3j268bktee3k6ffp0kv","reason":"running_behind"}
    HTTP/1.1 200 OK
    {"scheduled_date":"2026-12-25","window":{"start":"2026-12-24","end":"2026-12-25"},
     "last_move":{"from":{"date":"2026-12-24"},"to":{"date":"2026-12-25"},"by":"pro","reason":{"code":"running_behind"},"note":null,"inside_window":true},
     "allowed_actions":["move_inside_window"]}   (trimmed)

### 7.7 Seeded row 11
    GET /visits/01ma5nh3hwzwt4apen78syw1sa  (Dana)
    HTTP/1.1 200 OK
    {"d":"2026-12-28","window":"Dec 28 to 30","notice":{"code":"pro_kept_date","label":"You kept Monday, December 28. The dates you offered are closed."},
     "allowed_actions":["move_inside_window"],
     "blocked_actions":[{"action":"propose_dates","code":"proposal_limit_reached","label":"You’ve offered dates twice for this visit. You can still move it inside Morgan’s window."}]}
    GET …/move-options → [["2026-12-29",true],["2026-12-30",true]]

### 7.8 Row 11: an offer → 409 `proposal_limit_reached`
    POST /visits/01ma5nh3hwzwt4apen78syw1sa/proposals  {"option_ids":[Dec 31],"reason":"weather"}
    HTTP/1.1 409 Conflict
    {"code":"proposal_limit_reached","title":"You already offered dates twice for this visit."}

Still two proposals on row 11.

## 8. Races on PostgreSQL 15

### 8.1 `tests/Race`
    DB_CONNECTION=pgsql DB_HOST=127.0.0.1 DB_PORT=5432 DB_DATABASE=patchwell_race_b DB_USERNAME=isai DB_PASSWORD= \
      PATCHWELL_REQUIRE_RACE_TESTS=1 vendor/bin/pest tests/Race
    {"tool":"pest","result":"passed","tests":16,"passed":16,"assertions":172,"duration_ms":81250}

PostgreSQL 15.12, `pg_isready`: `/tmp:5432 - accepting connections`. Run from the clean export of `779dce0` at 16:54. (A first run in the worktree at 16:51 also passed 16 of 16, but it overlapped the other session's edits, so it is not counted.) The 16 include `WithdrawRaceTest`: "lets exactly one of the pro's withdraw and the customer's accept win" and "refuses a withdraw that read the proposal open, once the customer's accept has committed"; and `MoveRaceTest`: the customer's move against the pro's proposal (both orders), and the pro's move inside the window against the customer's move.

## 9. Flags

### Handshake off (`PATCHWELL_PRO_MOVE=true PATCHWELL_RESCHEDULE_HANDSHAKE=false`)

| Call | Request | Answer |
| --- | --- | --- |
| 9.1 | `GET /visits/<row 2>` as Dana | 200, `allowed_actions: ["move_inside_window"]`, `blocked_actions: []`: `propose_dates` in neither list |
| 9.2 | `GET /visits/<row 1>` as Dana | 200, `allowed_actions: ["move_inside_window"]`, `blocked_actions: []` (with the handshake on it was blocked with `proposal_limit_reached`, 7.3) |
| 9.3 | `GET /visits/<row 1>` as Morgan | 200, `["change_date","request_person"]` |
| 9.4 | `GET /visits/<row 2>/move-options` as Dana | 200, `data: []` (one-day window, no outside days) |
| 9.5 | `POST /visits/<row 2>/proposals` `{"option_ids":[Dec 26],"reason":"weather"}` | **409 `visit_not_movable`** "This visit can no longer be changed.", visit `allowed_actions: ["move_inside_window"]`; no proposal created |
| 9.6 | `POST /visits/<row 1>/move` `{"option_id":"pd_01ma5nh3j1gv79em3s7aw9te7c" (Dec 24, inside),"reason":"health"}` | **200**, date Dec 24, window kept, `last_move` `by: "pro"`, `reason: "health"`, `inside_window: true`; Dec 24 booked 0→1, Dec 25 2→1 |

### Pro-move off (no variable)

| Call | Request | Answer |
| --- | --- | --- |
| 9.7 | `GET /visits/<row 2>` as Dana | 200, `allowed_actions: []`, `blocked_actions: []` |
| 9.8 | `POST /visits/<row 2>/proposals` as Dana | **403 `wrong_role`**; no proposal created |
| 9.9 | `POST /proposals/01ma5nh3jttrnw032s2mf5wc7b/withdraw` (row 5's open proposal) as Dana | **403 `wrong_role`**; the proposal stayed `pending` |

## Idempotency

### I.1 Replaying the offer (same key and body as 4.3)
    HTTP/1.1 201 Created
    Content-Type: application/json
    Idempotent-Replayed: true
    {"data":{"proposal":{"id":"01ma5njgpwapksbdz45gcs33bd","status":"pending"}, …}}

One proposal on the visit, one `Reschedule Proposed` row for it, one `dates_offered` notice.

### I.2 The same key with another body → 422 `idempotency_key_reused`

### I.3 No key → 400
    HTTP/1.1 400 Bad Request
    Content-Type: application/problem+json
    {"code":"idempotency_key_required","title":"The Idempotency-Key header is required."}

## Pest

On a clean export of `779dce0` (SQLite):

    {"tool":"pest","result":"passed","tests":633,"passed":619,"assertions":3119,"skipped":14}

The 14 skipped are the race tests, which run only on PostgreSQL (8.1).

In the worktree at 16:52, with the other session's uncommitted edits (later `fabfa9d`) half applied, the suite answered 634 tests, 618 passed, 2 failed (`SeedTest` "seeds Morgan's visits … rows 1, 2, 5, 11, 12 and 13" and `ShowVisitProposalTest` "keeps a closed proposal for the record"), 14 skipped. That run is not evidence for either commit.

## Recheck on `5ddefa4`, after the review fixes

The "other session" above is the orchestrating session fixing PR B's review findings (`docs/evidence/17/review-b.md`). The `// BROKEN` line was its check of a rollback test being seen failing, and it was restored before `5ddefa4`. On `5ddefa4` the orchestrating session ran `migrate:fresh --seed` and called the two changed points over HTTP at 22:58 UTC.

With `PATCHWELL_PRO_MOVE=true`, Dana withdraws the seeded open proposal (row 5, Wednesday, December 23 that day):

    POST /api/v1/proposals/{proposal}/withdraw  (Dana, new Idempotency-Key)
    200 {"status":"withdrawn","title":"You offered other days for Wednesday, December 23","withdraw_label":null,
         "notice":{"code":"pro_kept_date","label":"You kept Wednesday, December 23. The dates you offered are closed."},
         "allowed":["move_inside_window","propose_dates"]}
    GET /api/v1/visits/{visit}  (Morgan)
    200 {"title":"Dana can’t make Wednesday, December 23","withdraw_label":null,
         "notice":{"code":"pro_kept_date","label":"Dana can make it after all. Wednesday, December 23 stands."}}

With `PATCHWELL_PRO_MOVE=false`, as shipped, on the same database (that visit and row 11 both meet row 9's condition):

    GET /api/v1/visits  (Morgan)  notice codes: ["date_passed","cancelled","completed"]
    GET /api/v1/visits  (Dana)    notice codes: ["date_passed","cancelled","completed"]

Result: pass. A closed proposal no longer reads "still yours" nor offers a withdraw, and `pro_kept_date` reaches neither side while `pro-move` is off. Pest on `5ddefa4`: `scripts/gate.sh api` ends `GATE GREEN (only: api)`, with 636 tests.

## Not covered

- At 16:56 the worktree held the `// BROKEN` line described above; no calls were made against it.
- A full day in a proposal → 409 `option_unavailable`, and past the cutoff → 409 `visit_not_movable`: not called over HTTP (the full day, Dec 27, was not tried; no seeded visit was past its 12:00 cutoff at 16:50 on Dec 18). Pest covers both in `ProposeDatesEndpointTest`.
