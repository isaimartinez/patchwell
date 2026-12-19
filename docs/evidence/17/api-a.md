# API evidence for #17, PR A

Branch `feat/17-pro-move-api` at `f650466`, run on Fri Dec 18 16:27 to 16:32 CST 2026 (22:27 to 22:32 UTC). Seeded with `migrate:fresh --seed` from `.env.example` copied to a local `.env` (not committed), SQLite, `QUEUE_CONNECTION=database`. After each change that notifies someone, `php artisan queue:work --stop-when-empty` ran before `GET /notifications`.

**The `pro-move` flag ships off.** The server ran with `PATCHWELL_PRO_MOVE=true` in its environment, except in 9.7 to 9.9, which show it off.

**`php artisan serve` drops the variable.** When a `.env` exists, `serve` without `--no-reload` passes only an allow-list of variables (`APP_ENV`, `PATH`, `PHP_INI_SCAN_DIR`, …) to the PHP server process. So `PATCHWELL_PRO_MOVE=true php artisan serve --port=8000` gave the pro no actions. Every run below used `php artisan serve --port=8000 --no-reload`, which passes the whole environment. Later runs of this check need the same flag or the variable in `.env`.

Seeded visits used. Today is 2026-12-18 in `America/Mexico_City`.

| Row | Id | Date | Window |
| --- | --- | --- | --- |
| 1 | `01ma5m94k2j2f709rjrzg7m0f9` | Dec 24 | Dec 24 to 25 |
| 2 | `01ma5m94k36csr9dr8gs6zkdvc` | Dec 19 | Dec 19 |
| 5 | `01ma5m94k6def3nrg32mvqfkqf` | Dec 23 | Dec 23, proposal open (Dec 25, 26) |
| 11 | `01ma5m94k7r5bd25wzx4bdya0m` | Dec 28 | Dec 28 to 30, two withdrawn proposals |
| 12 | `01ma5m94k4mkadhg6xa3xm2x6c` | Dec 15 | date passed |

Tokens came from `POST /auth/token` with `{"email":"<user>@patchwell.test","brand":"patchwell"}` → 201. Before the second seed: Morgan `2|rxAw…`, Dana `3|PD8F…`, Kai `4|T9RK…`. After the second seed (criterion 10): Morgan `1|yVBl…`, Dana `2|ODEe…`. In the calls below, `$C`, `$D` and `$K` are Morgan's, Dana's and Kai's tokens. Every POST sends `Accept: application/json`, `Content-Type: application/json` and a fresh `Idempotency-Key` UUID unless noted.

| Criterion | Result | Calls |
| --- | --- | --- |
| 1. Pro's move-options, split, `meta.reasons`, 409s | pass. Past 12:00 on the visit day is **unverified** over HTTP: the seed's nearest visit is tomorrow (Pest covers it) | 1.1–1.4 |
| 2. 422 `validation_failed` with `errors` | pass | 2.1–2.4 |
| 3. Move inside the window, the customer sees row 3, the notice and the event | pass | 3.1–3.6 |
| 4. Outside the window via move → 409 `approval_required`, nothing changed | pass (A's part). Offering N dates and "Dates sent" are **PR B** | 4.1–4.2 |
| 5. Deadline examples | **PR B** | none |
| 6. Withdraw | **PR B** | none |
| 7. Row 11: `proposal_limit_reached`, only inside days, moving still works | pass (A's part). A second open proposal → 409 `proposal_already_open` is **PR B** | 7.1–7.3 |
| 8. Races on PostgreSQL | **PR B** | none |
| 9. Handshake off; pro-move off | pass. A direct `POST /proposals` being refused is **PR B** (the route does not exist yet: 404) | 9.1–9.9 |
| 10. Decline → `customer_declined`, pro 404; accept → `customer_picked` | pass | 10.1–10.6 |
| Auth, own notices, cursor, idempotency | pass, with one finding on the order of notices (A.10) | A.1–A.12, 3.2 |

## 1. The pro's move-options

### 1.1 Row 1: days with room, split by `inside_window`, `meta.reasons`
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9/move-options -H 'Accept: application/json' -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[{"id":"pd_01ma5m9…","date":"2026-12-19","inside_window":false}, …20, 21, 22, 23 false…,
      {"date":"2026-12-25","inside_window":true}, {"date":"2026-12-26","inside_window":false},
      …28, 29, 30, 31 false…, {"date":"2027-01-01","inside_window":false}],
     "meta":{"reasons":[{"code":"weather","label":"Bad weather","note_required":false},
       {"code":"equipment","label":"Equipment problem","note_required":false},{"code":"health","label":"Health","note_required":false},
       {"code":"running_behind","label":"Running behind","note_required":false},{"code":"no_access","label":"Can’t get in","note_required":false},
       {"code":"other","label":"Other","note_required":true}]}}   (trimmed)

The list leaves out the visit's own date (Dec 24) and the full day in nine days (Dec 27). It starts tomorrow and stops at Jan 1, the last seeded pro day, which is inside the 14-day limit (Jan 7).

### 1.2 Row 2 (window of one day): only outside days
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k36csr9dr8gs6zkdvc/move-options -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[ Dec 20 … Jan 1, every one "inside_window":false, no Dec 27 ], "meta":{…}}   (trimmed)

### 1.3 Row 5, proposal open: 409 `visit_not_movable` with the visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k6def3nrg32mvqfkqf/move-options -H "Authorization: Bearer $D"
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"visit_not_movable","title":"This visit can no longer be changed.","visit":{"scheduled_date":{"date":"2026-12-23"},
     "notice":{"code":"answer_needed","label":"Waiting for Morgan"},"allowed_actions":["withdraw_proposal"],
     "blocked_actions":[{"action":"move_inside_window","code":"proposal_open","label":"Your dates are waiting for Morgan"},
                        {"action":"propose_dates","code":"proposal_open","label":"Your dates are waiting for Morgan"}]}}   (trimmed)

### 1.4 Row 12, date passed: 409 `visit_not_movable`
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k4mkadhg6xa3xm2x6c/move-options -H "Authorization: Bearer $D"
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"visit_not_movable","visit":{"notice":{"code":"date_passed", …},"allowed_actions":[],"blocked_actions":[]}}   (trimmed)

Past 12:00 on the visit day (`past_cutoff`): **unverified** over HTTP. The run was at 16:27 on Dec 18 and the nearest scheduled visit is Dec 19, so no seeded visit was past its cutoff. `tests/Unit/VisitActionsTest.php` and `tests/Feature/Visits/ProMoveOptionsTest.php` cover it in the Pest run below.

## 2. Validation on the pro's move

Row 1, `option_id` is the Dec 25 (inside) `pd_` id.

### 2.1 A note of 281 characters
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9/move -H "Authorization: Bearer $D" -H 'Idempotency-Key: <uuid>' -d '{"option_id":"pd_…","reason":"weather","note":"xxx…(281)"}'
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    {"code":"validation_failed","status":422,"errors":{"note":["The note field must not be greater than 280 characters."]}}

### 2.2 `other` with no note
    … -d '{"option_id":"pd_…","reason":"other"}'
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    {"code":"validation_failed","status":422,"errors":{"note":["The note field is required."]}}

### 2.3 No reason
    … -d '{"option_id":"pd_…"}'
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    {"code":"validation_failed","status":422,"errors":{"reason":["The reason field is required."]}}

### 2.4 A reason not on the list
    … -d '{"option_id":"pd_…","reason":"tired"}'
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    {"code":"validation_failed","status":422,"errors":{"reason":["The selected reason is invalid."]}}

After 2.1 to 2.4, `GET` of the visit still shows Dec 24 and `last_move: null`.

## 4. A day outside the window via move (A's part)

Run before 3. Before: 2 analytics rows (the seed's two `Reschedule Proposed`), Dana's Dec 24, 25 and 26 booked 1, 1 and 1, visit version 1.

### 4.1 Dec 26, outside the window: 409 `approval_required` with the visit
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9/move -H "Authorization: Bearer $D" -H 'Idempotency-Key: <uuid>' -d '{"option_id":"pd_… (Dec 26)","reason":"weather"}'
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"approval_required","title":"This day is outside the customer’s window, so it needs their answer.","status":409,
     "visit":{"id":"01ma5m94k2j2f709rjrzg7m0f9","scheduled_date":{"date":"2026-12-24"},"window":{"label":"Dec 24 to 25"},
              "last_move":null,"allowed_actions":["move_inside_window","propose_dates"]}}   (trimmed)

### 4.2 A `po_` id (row 5's offered day): 409 `option_unavailable`
    … -d '{"option_id":"po_01ma5m9…","reason":"weather"}'
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"option_unavailable","title":"That day is not available.","status":409,"visit":{"scheduled_date":{"date":"2026-12-24"}, …}}

After: still 2 analytics rows, Dec 24, 25 and 26 still booked 1, 1 and 1, version 1, `pro_tried_at` null. `queue:work` then found no jobs, and the `notifications` table had 0 rows, so none of the 422s or 409s sent a notice.

Offering one to three days, the held days, the deadline and "Dates sent" are **PR B**.

## 3. The pro moves inside the window

### 3.1 Row 1 to Dec 25, with reason and note
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9/move -H "Authorization: Bearer $D" -H 'Idempotency-Key: <key K>' -d '{"option_id":"pd_… (Dec 25)","reason":"equipment","note":"Mower belt snapped, back on Friday."}'
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"scheduled_date":{"date":"2026-12-25","label":"Friday, December 25"},"window":{"label":"Dec 24 to 25"},
     "last_move":{"from":{"date":"2026-12-24","label":"Thursday, December 24"},"to":{"date":"2026-12-25","label":"Friday, December 25"},
       "by":"pro","reason":{"code":"equipment","label":"Equipment problem"},"note":"Mower belt snapped, back on Friday.",
       "inside_window":true,"at":"2026-12-18T22:29:10Z"},
     "allowed_actions":["move_inside_window","propose_dates"],"notice":null}}   (trimmed)

### 3.2 The same request and key again: replayed
    (same command, same Idempotency-Key K)
    HTTP/1.1 200 OK
    Content-Type: application/json
    Idempotent-Replayed: true
    {"data":{"scheduled_date":{"date":"2026-12-25"},"last_move":{"by":"pro", …}}}   (trimmed)

The same key with another body (`"reason":"weather"`) → `422` `idempotency_key_reused`. No key → `400` `idempotency_key_required`.

### 3.3 The customer's view (row 3)
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9 -H "Authorization: Bearer $C"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"scheduled_date":{"label":"Friday, December 25"},"window":{"label":"Dec 24 to 25"},"pro":{"first_name":"Dana"},
     "last_move":{"from":{"label":"Thursday, December 24"},"to":{"label":"Friday, December 25"},"by":"pro",
       "reason":{"code":"equipment","label":"Equipment problem"},"note":"Mower belt snapped, back on Friday.","inside_window":true},
     "notice":null,"allowed_actions":["change_date","request_person"]}}   (trimmed)

### 3.4 The customer's notice
Before `queue:work`, Morgan's `GET /notifications` → `{"data":[],"meta":{"next_cursor":null}}`. The worker then ran one `App\Notifications\VisitNotice` job. It ran only one, even after the replay in 3.2.

    curl -sS -i http://localhost:8000/api/v1/notifications -H "Authorization: Bearer $C"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[{"id":"a3301294-…","code":"moved_by_pro","title":"Dana moved your visit to Friday, December 25",
      "body":"It’s still inside your window. Equipment problem: “Mower belt snapped, back on Friday.”",
      "visit_id":"01ma5m94k2j2f709rjrzg7m0f9","created_at":"2026-12-18T22:29:16Z"}],"meta":{"next_cursor":null}}

Dana's own `GET /notifications` at the same time: `{"data":[]}`.

### 3.5 The analytics row
    sqlite3 apps/api/database/database.sqlite "select * from analytics_events order by rowid;"
    3|Visit Moved|2|patchwell|{"visit_id":"01ma5m94k2j2f709rjrzg7m0f9","original_date":"2026-12-24","from":"2026-12-24","to":"2026-12-25",
      "initiated_by":"pro","inside_window":true,"reason":"equipment","via":"buttons"}|2026-12-18 22:29:10

There is one `Visit Moved` row after the move and its replay.

### 3.6 The database after the move
    select version, scheduled_date, original_date, window_start, window_end, pro_tried_at is not null from visits where id='01ma5m94k2j2f709rjrzg7m0f9';
    2|2026-12-25|2026-12-24|2026-12-24|2026-12-25|1
    select date, booked from pro_days where pro_id=2 and date in ('2026-12-24','2026-12-25');
    2026-12-24|0
    2026-12-25|2

The version went up by one. The window was kept, `original_date` stayed, `pro_tried_at` was set, and the days were swapped.

## 7. Row 11 (A's part)

### 7.1 The pro's view
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k7r5bd25wzx4bdya0m -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"scheduled_date":{"date":"2026-12-28"},"window":{"label":"Dec 28 to 30"},"proposal":{"status":"withdrawn", …},
     "allowed_actions":["move_inside_window"],
     "blocked_actions":[{"action":"propose_dates","code":"proposal_limit_reached",
       "label":"You’ve offered dates twice for this visit. You can still move it inside Morgan’s window."}]}}   (trimmed)

### 7.2 move-options: only the inside days
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k7r5bd25wzx4bdya0m/move-options -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[{"date":"2026-12-29","inside_window":true},{"date":"2026-12-30","inside_window":true}],"meta":{"reasons":[ …6… ]}}   (trimmed)

### 7.3 Moving inside still works
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma5m94k7r5bd25wzx4bdya0m/move -H "Authorization: Bearer $D" -H 'Idempotency-Key: <uuid>' -d '{"option_id":"pd_… (Dec 29)","reason":"other","note":"Second job ran long that week."}'
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"scheduled_date":{"date":"2026-12-29"},"window":{"label":"Dec 28 to 30"},
     "last_move":{"by":"pro","reason":{"code":"other", …},"inside_window":true, …},
     "allowed_actions":["move_inside_window"],"blocked_actions":[{"action":"propose_dates","code":"proposal_limit_reached", …}]}}   (trimmed)

A second open proposal → 409 `proposal_already_open` is **PR B** (`POST /visits/{visit}/proposals` does not exist yet).

## 9. The switches

### Handshake off: restarted with `PATCHWELL_PRO_MOVE=true PATCHWELL_RESCHEDULE_HANDSHAKE=false`

### 9.1 Row 2: only `move_inside_window`, `propose_dates` in neither list
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k36csr9dr8gs6zkdvc -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"allowed_actions":["move_inside_window"],"blocked_actions":[]}}   (trimmed)

Row 1, which by then had a one-day window from the customer's move in A.12, showed `["move_inside_window"]` and `[]`.

### 9.2 Row 11: the limit's block is gone too, since there is nothing to offer
    {"data":{"window":{"label":"Dec 28 to 30"},"scheduled_date":{"date":"2026-12-29"},"allowed_actions":["move_inside_window"],"blocked_actions":[]}}   (trimmed)

### 9.3 Row 2's move-options: no outside days, so an empty list
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k36csr9dr8gs6zkdvc/move-options -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[], "meta":{"reasons":[…]}}   (trimmed)

### 9.4 Row 11's move-options: only inside days
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[{"date":"2026-12-28","inside_window":true},{"date":"2026-12-30","inside_window":true}], …}   (trimmed)

### 9.5 Moving inside still works
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma5m94k7r5bd25wzx4bdya0m/move -H "Authorization: Bearer $D" -H 'Idempotency-Key: <uuid>' -d '{"option_id":"pd_… (Dec 30)","reason":"health"}'
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"scheduled_date":{"date":"2026-12-30"},"last_move":{"by":"pro","reason":{"code":"health", …},"inside_window":true, …},"allowed_actions":["move_inside_window"]}}   (trimmed)

### 9.6 A direct proposal is refused: **PR B**
`POST /visits/01ma5m94k36csr9dr8gs6zkdvc/proposals` answers `404 application/problem+json`: the route is PR B's.

### Pro-move off: restarted with neither variable (the shipped default)

### 9.7 The pro gets no actions
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k7r5bd25wzx4bdya0m -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"allowed_actions":[],"blocked_actions":[]}}   (trimmed)

Row 5 for the pro also showed `[]` and `[]`, so there is no `withdraw_proposal`.

### 9.8 move-options: 403 `wrong_role`
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k7r5bd25wzx4bdya0m/move-options -H "Authorization: Bearer $D"
    HTTP/1.1 403 Forbidden
    Content-Type: application/problem+json
    {"code":"wrong_role","status":403,"title":"This is not available to you."}

### 9.9 move: 403 `wrong_role`
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma5m94k7r5bd25wzx4bdya0m/move -H "Authorization: Bearer $D" -H 'Idempotency-Key: <uuid>' -d '{"option_id":"pd_x","reason":"health"}'
    HTTP/1.1 403 Forbidden
    Content-Type: application/problem+json
    {"code":"wrong_role","status":403}

## 10. The pro learns what the customer did

Restarted with `PATCHWELL_PRO_MOVE=true`.

### 10.1 The customer declines row 5's proposal
Before the decline, Dana's `GET` of row 5 showed `allowed_actions: ["withdraw_proposal"]` and the proposal `pending`.

    curl -sS -i -X POST http://localhost:8000/api/v1/proposals/<row 5's proposal id>/decline -H "Authorization: Bearer $C" -H 'Idempotency-Key: <uuid>' -d '{}'
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"status":"needs_pro","notice":{"code":"looking_for_pro","label":"You asked for another pro. Wednesday, December 23 stays booked while we look for one."},"proposal":{"status":"declined", …}}}   (trimmed)

### 10.2 The pro's notice (after `queue:work`; there was none before it)
    curl -sS -i http://localhost:8000/api/v1/notifications -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[{"id":"6c8793fe-…","code":"customer_declined","title":"Morgan chose another pro",
      "body":"Wednesday, December 23’s visit left your list, and the day is free again.",
      "visit_id":"01ma5m94k6def3nrg32mvqfkqf","created_at":"2026-12-18T22:32:06Z"}],"meta":{"next_cursor":null}}

Morgan's notices still hold only `moved_by_pro` codes.

### 10.3 The released pro can no longer open the visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k6def3nrg32mvqfkqf -H "Authorization: Bearer $D"
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    {"code":"not_found","status":404}

It is also gone from Dana's `GET /visits`.

### 10.4 Fresh `migrate:fresh --seed`, then the customer accepts
The new row 5 id is `01ma5mhq4n1w173mc4e4ts6xst`, with its proposal `pending` for Dec 25 and Dec 26.

    curl -sS -i -X POST http://localhost:8000/api/v1/proposals/<proposal id>/accept -H "Authorization: Bearer $C" -H 'Idempotency-Key: <uuid>' -d '{"option_id":"po_… (Dec 26)"}'
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"status":"scheduled","scheduled_date":{"label":"Saturday, December 26"},
     "last_move":{"by":"customer","reason":{"code":"equipment", …},"inside_window":false, …},"proposal":{"status":"accepted", …}}}   (trimmed)

### 10.5 The pro's notice
    curl -sS -i http://localhost:8000/api/v1/notifications -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[{"id":"550b20f9-…","code":"customer_picked","title":"Morgan picked Saturday, December 26",
      "body":"Wednesday, December 23 is off your list.","visit_id":"01ma5mhq4n1w173mc4e4ts6xst",
      "created_at":"2026-12-18T22:32:18Z"}],"meta":{"next_cursor":null}}

### 10.6 The pro still has the visit (row 6)
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5mhq4n1w173mc4e4ts6xst -H "Authorization: Bearer $D"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"scheduled_date":{"label":"Saturday, December 26"},"last_move":{"by":"customer", …},"allowed_actions":["move_inside_window","propose_dates"],"notice":null}}   (trimmed)

## Auth, own notices, cursor

### A.1 to A.3 No token: 401
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9 -H 'Accept: application/json'
    curl -sS -i http://localhost:8000/api/v1/notifications -H 'Accept: application/json'
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9/move-options -H 'Accept: application/json'
    HTTP/1.1 401 Unauthorized   (each)
    Content-Type: application/problem+json
    {"code":"unauthenticated","status":401}

### A.4 to A.6 Another pro (Kai) on Dana's visit: 404
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9 -H "Authorization: Bearer $K"
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9/move-options -H "Authorization: Bearer $K"
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9/move -H "Authorization: Bearer $K" -H 'Idempotency-Key: <uuid>' -d '{"option_id":"pd_…","reason":"weather"}'
    HTTP/1.1 404 Not Found   (each)
    Content-Type: application/problem+json
    {"code":"not_found","status":404}

### A.7, A.8 Kai's own lists are empty
`GET /notifications` → `{"data":[],"meta":{"next_cursor":null}}`. `GET /visits` → `[]`.

### A.9, A.10 The cursor
Dana then moved row 1 inside its window 19 more times, 3.2 s apart, and each move answered `200 OK`. `queue:work` drained the 19 jobs at once. Morgan then had 21 notices and Dana 0.

    curl -sS -i http://localhost:8000/api/v1/notifications -H "Authorization: Bearer $C"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[ 20 notices, from 22:30:57Z down to "Dana moved your visit to Tuesday, December 29" at 22:29:27Z ],
     "meta":{"next_cursor":"eyJjIjoiMjAyNi0xMi0xOCAyMjoyOToyNyIs…"}}   (trimmed)

    curl -sS -i "http://localhost:8000/api/v1/notifications?cursor=eyJjIjoiMjAyNi0xMi0xOCAyMjoyOToyNyIs…" -H "Authorization: Bearer $C"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[{"code":"moved_by_pro","title":"Dana moved your visit to Friday, December 25","visit_id":"01ma5m94k2j2f709rjrzg7m0f9","created_at":"2026-12-18T22:29:16Z"}],"meta":{"next_cursor":null}}

The two pages share no id and together hold all 21. `?cursor=garbage` → `422` `validation_failed`.

**Finding (not a criterion of the ticket).** The 19 notices drained in one worker run all carry `created_at` 22:30:57. That is the time the worker wrote them, not the time of each move. Within that second they are ordered by `id`, which is a random UUID. So page 1 does not list them in the order the moves happened. The first row on the page is `f2d46eec…` ("Thursday, December 24"), but the table's rowid order puts `6631b142…`, the first of the 19 moves, first and a different notice last. The cursor is still exact: no notice is repeated or skipped. "Newest first" holds only across seconds. A worker that runs all the time, as in the demo deploy, makes same-second notices rare, but when they happen their order is still random.

### A.11 The customer's move-options: the customer's list, nothing of the pro's
    curl -sS -i http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9/move-options -H "Authorization: Bearer $C"
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":[ Dec 19 … Jan 1 without the visit's date (Dec 24) or Dec 27; inside_window true only on Dec 25 ],"meta":{"reasons":[ …6… ]}}   (trimmed)

The customer's `GET` of the visit (3.3) lists only `change_date` and `request_person`. No pro action reaches the customer.

### A.12 A customer's `reason` and `note` are ignored, and `original_date` stays after the pro's move
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma5m94k2j2f709rjrzg7m0f9/move -H "Authorization: Bearer $C" -H 'Idempotency-Key: <uuid>' -d '{"option_id":"pd_… (Dec 26)","reason":"weather","note":"ignored?"}'
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"scheduled_date":{"date":"2026-12-26"},"window":{"label":"Dec 26"},
     "last_move":{"by":"customer","reason":null,"note":null,"inside_window":false, …},"allowed_actions":["change_date","request_person"]}}   (trimmed)
    select original_date, scheduled_date from visits where id='01ma5m94k2j2f709rjrzg7m0f9';
    2026-12-24|2026-12-26

The customer's move sent Dana no notice: after `queue:work`, Dana still had 0.

## Pest

    cd apps/api && vendor/bin/pest
    {"tool":"pest","result":"passed","tests":545,"passed":534,"assertions":2522,"duration_ms":11255,"skipped":11}

In the agent's shell, Pest printed its summary as this JSON line: 545 tests, 534 passed, 11 skipped, 2522 assertions and no failures.

Each server was stopped by its task id, and port 8000 was free at the end.
