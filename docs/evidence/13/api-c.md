# API evidence for #13, criterion 6 (PR C)

Branch `feat/13-idempotency-wait` at `50b2102`. The real calls ran at `1226870`; the review then changed only the tests, so they were not run again.

## Real calls on PostgreSQL

`php artisan serve` with `PHP_CLI_SERVER_WORKERS=4` on the local PostgreSQL 15, database `patchwell_verify`, after `migrate:fresh --seed`. Nothing in the app was changed for this. `psql` takes a row lock on the visit for 4 s, so the first accept inserts its key, then waits inside its transaction. One second later a retry with the same `Idempotency-Key` arrives. The script is `verify-13c.sh`.

    run at 2026-12-18T00:45:37Z, PostgreSQL, php artisan serve with 4 workers
    before: visit version 2, keys 0, accepted events 0
    request 1: sent 00:45:38.229, answered 00:45:41.790: HTTP/1.1 200 OK  body sha256 181b20ee359b
    request 2: sent 00:45:39.245, answered 00:45:41.794: HTTP/1.1 200 OK Idempotent-Replayed: true body sha256 181b20ee359b
    after: visit version 3, date 2026-12-24, keys 1, accepted events 1, moved events 1

The retry was sent while the first request was still running, and it answered only after the first one did. Its body is the same and it is marked as replayed. The visit moved once: one key and one event of each kind.

## Race tests

`tests/Race/IdempotencyRaceTest.php` runs the same request through the whole HTTP kernel in two processes. Each process records when it read and inserted the key and when it was about to commit or fail. The retry starts only when the first request signals that its key is inserted. The tests assert orderings that hold by construction, so they cannot pass without a real overlap. In CI, `PATCHWELL_REQUIRE_RACE_TESTS=1` turns a skipped race test into a failure.

1. A retry during the first request waits, then replays: both 200, one replayed, the same body, one change.
2. The first request fails (500) while the retry waits: the retry then runs the request itself, and nothing of the first is kept.

Three runs in a row of `vendor/bin/pest tests/Race` on the local PostgreSQL with that variable set, on the final commit, all with `"tests":7,"passed":7`. On SQLite with the variable set, the 5 race tests fail with the message that names the variable. With the replay branch removed from `Idempotency.php`, test 1 fails: `Failed asserting that 500 is identical to 200.` I reproduced this myself after the implementer, then restored the file and confirmed it identical. The other ways each test was seen failing are in `tests-seen-failing-api.md`, section "PR C".

Full suite: `GATE GREEN (only: api)` on SQLite (182 tests). On PostgreSQL, 181 pass and 1 is a SQLite-only skip.

The middleware needed no change. The retry's key insert blocks on the first transaction's uncommitted key, then hits the unique index, and the catch replays the saved answer. If the first transaction rolls back instead, the retry's insert goes through and the retry does the work itself.
