# API evidence for #18, PR A

Branch `feat/18-proposals-expire` at `f5e1a0b`, run on Sat Dec 19 12:46 CST 2026. Seeded with `migrate:fresh --seed` on SQLite. The API ran with PHP's built-in server and Laravel's router script from `public/`, with `PATCHWELL_PROPOSAL_EXPIRY=true` in the environment. The switch is off by default, so the switch had to be set for the run. Notices are queued, so `php artisan queue:work --stop-when-empty` ran before each read of `GET /notifications`.

Deadlines were moved by updating `reschedule_proposals.created_at` and `expires_at` in the database with `sqlite3`, since a real deadline is hours away. The tests freeze the clock instead.

| Criterion | Result | Calls |
| --- | --- | --- |
| 1. One reminder halfway, none on the second run | pass | A.1, A.2, A.3 |
| 2. Past the deadline: expired, days released, `needs_pro` with the date kept, committed before the answer | pass | A.2, A.4, B.3, B.4, C.1 |
| 3. Accept and expiry at once on PostgreSQL: exactly one wins | pass | D.1 |
| 4. Each side is told (API side) | pass | A.3, A.5, A.6, B.5, B.6 |
| 6. The scheduler stopped: an expired proposal shows as expired anyway | pass | B.3 |

Criteria 5, 7 and 8 are PRs B and C. The app's side of criterion 4 is PR C: not checked here.

## A. The scheduler: a reminder (Patchwell) and an expiry (Quillmoor)

Morgan's proposal from Dana: `created_at` 13 hours ago and `expires_at` in 11 hours, so it is past halfway. Rowan's proposal from Avery: `expires_at` one minute ago.

### A.1 With the switch off, the command changes nothing
    $ PATCHWELL_PROPOSAL_EXPIRY=false php artisan patchwell:proposal-deadlines
    The proposal expiry switch is off (PATCHWELL_PROPOSAL_EXPIRY). Nothing was changed.
    exit 0

### A.2 Two runs: one reminder and one expiry, then nothing
    $ php artisan patchwell:proposal-deadlines
    Reminded 1, expired 1, failed 0.
    exit 0
    $ php artisan patchwell:proposal-deadlines
    Reminded 0, expired 0, failed 0.
    exit 0

    reschedule_proposals
    Dana's (Patchwell)   pending  reminded_at 2026-12-19 18:45:02
    Avery's (Quillmoor)  expired  closed_at   2026-12-19 18:45:02

    Rowan's visit: status needs_pro, pro_id null, scheduled_date 2026-12-24, version 3

    Avery's days      before  after
    2026-12-24 (visit)   1      0
    2026-12-26 (held)    1      0
    2026-12-27 (held)    1      0

    analytics_events: Reschedule Expired, user_id null, brand quillmoor,
    {"visit_id":"01ma7swsph9bh9avhfj5xbd94p","minutes_open":1440}

### A.3 Morgan reads the reminder with the dates
    curl -sS -i http://localhost:8000/api/v1/notifications -H 'Authorization: Bearer 1|CWMw…'
    HTTP/1.1 200 OK
    {"code":"answer_reminder","title":"Dana is waiting for your answer","body":"Pick Saturday, December 26 or Sunday, December 27 by Saturday, December 19, 11:45 pm."}
    {"code":"dates_offered", ...}   (the notice from the seed)

### A.4 Rowan's visit is row 8
    curl -sS -i http://localhost:8000/api/v1/visits/01ma7swsph9bh9avhfj5xbd94p -H 'Authorization: Bearer 2|6wZb…'
    HTTP/1.1 200 OK
    {"status":"needs_pro","status_label":"Looking for a pro","scheduled_date":{"date":"2026-12-24","label":"Thursday, December 24"},"pro":null,
     "notice":{"code":"looking_for_pro","label":"Time to answer ran out, so we’re looking for another pro. Thursday, December 24 stays booked."},
     "proposal":{"status":"expired"},"allowed_actions":["request_person"],
     "blocked_actions":[{"action":"change_date","code":"looking_for_pro","label":"We’re looking for another pro. You can change the date once one takes the visit."}]}

### A.5 Rowan reads that time ran out
    curl -sS -i http://localhost:8000/api/v1/notifications -H 'Authorization: Bearer 2|6wZb…'
    {"code":"time_ran_out","title":"Time to answer ran out","body":"Thursday, December 24 stays booked. We’re looking for another pro."}

### A.6 Avery reads that no answer came, and the visit left Avery's list
    curl -sS -i http://localhost:8000/api/v1/notifications -H 'Authorization: Bearer 3|4B95…'
    {"code":"no_answer","title":"No answer from Rowan in time","body":"Thursday, December 24’s visit left your list, and the day is free again.","visit_id":"01ma7swsph9bh9avhfj5xbd94p"}

    curl -sS -i http://localhost:8000/api/v1/visits/01ma7swsph9bh9avhfj5xbd94p -H 'Authorization: Bearer 3|4B95…'
    HTTP/1.1 404 Not Found
    {"code":"not_found","status":404}

    GET /visits as Avery: the visit's id is not in the list (index null).

## B. The scheduler never runs: the first request expires (Patchwell)

Dana's proposal, already reminded in A, gets `expires_at` one minute ago. `patchwell:proposal-deadlines` is not run again.

### B.1 No token
    curl -sS -i http://localhost:8000/api/v1/visits/01ma7swrxq5rh5xas6vreyee5q
    HTTP/1.1 401 Unauthorized

### B.2 A stranger's request changes nothing
    curl -sS -i http://localhost:8000/api/v1/visits/01ma7swrxq5rh5xas6vreyee5q -H 'Authorization: Bearer 2|…'   (Rowan, another brand's customer)
    HTTP/1.1 404 Not Found
    visit: scheduled, version 2. proposal: pending.

### B.3 Morgan's first read shows the expiry
    curl -sS -i http://localhost:8000/api/v1/visits/01ma7swrxq5rh5xas6vreyee5q -H 'Authorization: Bearer 1|…'
    HTTP/1.1 200 OK
    {"status":"needs_pro","scheduled_date":"Thursday, December 24","pro":null,
     "notice":{"code":"looking_for_pro","label":"Time to answer ran out, so we’re looking for another pro. Thursday, December 24 stays booked."},
     "proposal":{"status":"expired"}}   (trimmed)

### B.4 Dana's days were released by that read
    Dana's days       before  after
    2026-12-24 (visit)   1      0
    2026-12-26 (held)    1      0
    2026-12-27 (held)    1      0

### B.5 Dana lost the visit and was told
    GET /visits/01ma7swrxq5rh5xas6vreyee5q as Dana   HTTP/1.1 404 Not Found
    GET /visits as Dana                              the visit's id is not in the list
    GET /notifications as Dana                       {"code":"no_answer","title":"No answer from Morgan in time","body":"Thursday, December 24’s visit left your list, and the day is free again."}

### B.6 Morgan was told
    GET /notifications as Morgan   {"code":"time_ran_out","title":"Time to answer ran out","body":"Thursday, December 24 stays booked. We’re looking for another pro."}

## C. A late accept: 409, and the expiry stays (fresh seed)

Rowan's proposal from Avery gets `expires_at` one minute ago. Nothing reads the visit first.

### C.1 Accept after the deadline
    curl -sS -i -X POST http://localhost:8000/api/v1/proposals/<Avery's proposal>/accept -H 'Authorization: Bearer …' -H 'Idempotency-Key: <uuid>' -d '{"option_id":"po_…"}'
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"code":"proposal_closed","title":"These dates are closed, so nothing moved.",
     "visit":{"status":"needs_pro","pro":null,"notice":"looking_for_pro","proposal":"expired"}}   (trimmed)

    After the answer: visit needs_pro, pro_id null, version 3; proposal expired with closed_at.
    Reschedule Accepted events: 0. Idempotency keys saved: 0 (an error keeps no key).

## D. Accept against expiry on PostgreSQL

### D.1 The race
    $ DB_CONNECTION=pgsql DB_HOST=127.0.0.1 DB_PORT=5432 DB_DATABASE=patchwell_race_t18 DB_USERNAME=<os user> DB_PASSWORD= \
      PATCHWELL_REQUIRE_RACE_TESTS=1 vendor/bin/pest tests/Race/ExpireRaceTest.php
    {"tool":"pest","result":"passed","tests":3,"passed":3,"assertions":36}

PostgreSQL 15.12, local. The three cases and the run with the status guard removed are in `tests-seen-failing.md`.

Pest on SQLite: `{"tool":"pest","result":"passed","tests":679,"passed":662,"assertions":3491,"skipped":17}`. The 17 skipped are the race tests, which need PostgreSQL.
