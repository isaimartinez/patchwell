# API evidence for #18, PR B

Branch `feat/18-assign-pro` at `e80eb53`, run on Sun Dec 20 15:28 CST 2026. Seeded with `migrate:fresh --seed` on SQLite. As in PR A, the API ran with PHP's built-in server and Laravel's router script from `public/`, with `PATCHWELL_PROPOSAL_EXPIRY=true` in the environment, since the switch is off by default. Notices are queued, so `php artisan queue:work --stop-when-empty` ran before reading `GET /notifications`.

The local `.env` leaves `pro-move` off, so the API was restarted with `PATCHWELL_PRO_MOVE=true` before call 5.7, to show the new pro's actions as they are on the live demo.

| Criterion | Result | Calls |
| --- | --- | --- |
| 5. Another seeded pro of the same brand takes a `needs_pro` visit: `scheduled`, the same date, and the customer sees the new pro and that the date is the same (row 10) | pass | 5.1 to 5.9 |
| 7. The daily check reports a `booked` that differs from the real count of visits and holds | pass | 7.1, 7.2 |

Criteria 1 to 4 and 6 are PR A (`api-a.md`). Criterion 8 and the app's side of criteria 4 and 5 are PR C: not checked here.

## 7. The daily check

### 7.1 A clean seed: nothing to report, and the check is scheduled before the reset
    $ php artisan patchwell:check-booked
    All 56 pro days match their scheduled visits and held offers.
    exit 0

    $ php artisan schedule:list
     * * * * * php artisan patchwell:proposal-deadlines
     30 8 * * * php artisan patchwell:check-booked
     0 9 * * * php artisan patchwell:demo-reset

The seed's full day now has real visits behind it (Riley's for Dana, Sasha's for Avery):

    name   date        booked  capacity  scheduled visits
    Dana   2026-12-29  3       3         3
    Avery  2026-12-29  3       3         3

### 7.2 A changed counter and a lost hold are each reported, and nothing is fixed
Kai's day set one too high, and one of the days held by Avery's pending proposal set one too low, with `sqlite3`:

    $ php artisan patchwell:check-booked
    Pro day 01maanpjeky6p3afhkxg2t2d4y (pro 3, 2026-12-25): booked 2, real 1 = 1 scheduled visits + 0 held offers.
    Pro day 01maanpke7kcgg30bg6zk1tqpw (pro 6, 2026-12-27): booked 0, real 1 = 0 scheduled visits + 1 held offers.
    2 of 56 pro days differ from their scheduled visits and held offers.
    exit 1

    storage/logs/laravel.log
    local.WARNING: A pro day's booked differs from its real count. {"pro_day_id":"01maanpjeky6p3afhkxg2t2d4y","pro_id":3,"date":"2026-12-25","booked":2,"real":1,"visits":1,"holds":0}
    local.WARNING: A pro day's booked differs from its real count. {"pro_day_id":"01maanpke7kcgg30bg6zk1tqpw","pro_id":6,"date":"2026-12-27","booked":0,"real":1,"visits":0,"holds":1}

    pro_days after the check: 2 and 0, as they were set. Restored by hand, the check is clean again (exit 0).

## 5. Another pro takes the visit

Morgan's visit from the seed, with Dana's pending proposal, on Friday, December 25.

### 5.1 A visit that does not need a pro is refused
    $ php artisan patchwell:assign-pro 01maanpje5fa0vq3ky57gyw0ks --pro=kai@patchwell.test
    The visit is scheduled. Only a visit that needs a pro can be given to another one.
    exit 1

### 5.2 Morgan asks for another pro, through the API
    curl -sS -i -X POST http://localhost:8000/api/v1/proposals/01maanpjf2q5dgm22adxxbypbs/decline -H 'Authorization: Bearer 1|BtzP…' -H 'Idempotency-Key: …' -d '{"reason":"request_person"}'
    HTTP/1.1 200 OK

    visits: status needs_pro, pro_id null, scheduled_date 2026-12-25, version 3

### 5.3 Each refusal exits 1 and writes nothing
    --pro=dana@patchwell.test    Dana was released from this visit. Pick another pro.           exit 1
    --pro=jules@quillmoor.test   Jules is a pro of quillmoor, and the visit is patchwell’s.     exit 1
    --pro=morgan@patchwell.test  Morgan is not a pro.                                           exit 1
    --pro=nobody@patchwell.test  No user has the email nobody@patchwell.test.                    exit 1

    analytics_events where name = 'Visit Assigned': 0

### 5.4 Without `--pro`, the brand's other pro takes it on the same date
    $ php artisan patchwell:assign-pro 01maanpje5fa0vq3ky57gyw0ks
    Kai took the visit on Friday, December 25.
    exit 0

    visits: status scheduled, pro Kai, scheduled_date 2026-12-25, version 4
    Kai's day 2026-12-25: booked 1
    analytics_events: Visit Assigned, user Kai, brand patchwell, {"visit_id":"01maanpje5fa0vq3ky57gyw0ks","original_date":"2026-12-25"}

### 5.5 A second run changes nothing, and the counters still match
    $ php artisan patchwell:assign-pro 01maanpje5fa0vq3ky57gyw0ks
    The visit is scheduled. Only a visit that needs a pro can be given to another one.
    exit 1

    $ php artisan patchwell:check-booked
    All 56 pro days match their scheduled visits and held offers.
    exit 0

### 5.6 Morgan sees row 10: the new pro, and the date is the same
    curl -sS -i http://localhost:8000/api/v1/visits/01maanpje5fa0vq3ky57gyw0ks -H 'Authorization: Bearer 1|BtzP…'
    HTTP/1.1 200 OK
    {"status":"scheduled","scheduled_date":{"date":"2026-12-25","label":"Friday, December 25"},"pro":{"name":"Kai","first_name":"Kai"},
     "notice":{"code":"pro_assigned","label":"Kai took your visit. The date is the same."},"proposal":{"status":"declined"}}

### 5.7 Morgan's notices
    curl -sS -i http://localhost:8000/api/v1/notifications -H 'Authorization: Bearer 1|BtzP…'
    {"code":"pro_assigned","title":"Kai took your visit","body":"Friday, December 25 stays the same."}
    {"code":"dates_offered", ...}   (the notice from the seed)

### 5.8 Kai sees row 1: no notice and not Dana's proposal
    curl -sS -i http://localhost:8000/api/v1/visits/01maanpje5fa0vq3ky57gyw0ks -H 'Authorization: Bearer 2|Zf2b…'
    HTTP/1.1 200 OK
    {"status":"scheduled","customer":"Morgan","notice":null,"proposal":null,"allowed_actions":["propose_dates"]}

The visit's window is one day (December 25), so `move_inside_window` is in neither list, as section 7 says.

### 5.9 Dana no longer reads the visit, and Morgan's list shows the new pro
    curl -sS -i http://localhost:8000/api/v1/visits/01maanpje5fa0vq3ky57gyw0ks -H 'Authorization: Bearer 3|42EW…'
    HTTP/1.1 404 Not Found

    curl -sS -i http://localhost:8000/api/v1/visits -H 'Authorization: Bearer 1|BtzP…'
    {"status":"scheduled","pro":"Kai","notice":"pro_assigned"}   (Morgan's visit, trimmed)

This run was at `e80eb53`, before the review. Two review fixes came after it, each covered by `AssignProTest` and not by this run: with the switch off the command now refuses with exit 1 and writes nothing, and the assignment clears the released pro's `last_move`.

Pest: 720 tests, 703 passed, 17 skipped (the PostgreSQL race tests), 3709 assertions.
