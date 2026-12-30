# #104: tests seen failing

`apps/api/tests/Feature/RefusedValuesTest.php`, run before any fix on 2026-12-30, on an empty PostgreSQL 17 and on SQLite in memory. From `apps/api`, for PostgreSQL:

    DB_CONNECTION=pgsql DB_HOST=127.0.0.1 DB_PORT=55432 DB_DATABASE=patchwell DB_USERNAME=patchwell DB_PASSWORD=patchwell \
      vendor/bin/pest tests/Feature/RefusedValuesTest.php

29 tests: 22 failed on PostgreSQL, 20 on SQLite. The columns say what the API answered.

| Test | Value | PostgreSQL | SQLite |
| --- | --- | --- | --- |
| visit cursor, both parts of the list | `2026-02-31`, `2026-13-01`, `0000-01-01` | 500, `SQLSTATE[22008]: Datetime field overflow` | 200 |
| visit cursor, both parts of the list | a line break after the date | 200 | 200 |
| notice cursor | `2026-02-31 10:00:00`, year zero, hour 25, second 61 | 500, `SQLSTATE[22008]` | 200 |
| notice cursor | an id of 36 hyphens | 500, `SQLSTATE[22P02]: Invalid text representation` | 200 |
| every route with a token | id `9223372036854775808`, and 40 nines | 500 on all 15 | 401, so this test passed |
| move | `option_id` that is not UTF-8, customer and pro | 500, `SQLSTATE[22021]: Character not in repertoire` | 409 |
| move | `note` that is not UTF-8 | 500, `Trying to access array offset on int` in `VisitResource` | 500, the same |
| proposal | `option_ids` that is not UTF-8 | 500, `SQLSTATE[22021]` | 409 |
| proposal | `note` that is not UTF-8 | 500, `SQLSTATE[22021]` | 500, `Malformed UTF-8 characters` |
| message to the assistant | `body` that is not UTF-8 | 500, `SQLSTATE[22021]` | 200 |
| idempotency key | not UTF-8 | 500, `SQLSTATE[22021]` | 201 |

Seven passed on PostgreSQL before the fix. They are kept as guards:

| Test | Why it already passed |
| --- | --- |
| the tokens the API made | Nothing was wrong with them. It guards the new check on the id |
| sign-in, email that is not UTF-8 | The `email` rule refuses it: 422 |
| sign-in, email with a NUL character | No such person: 404 |
| NUL character in `option_id`, `option_ids`, `note`, `body` | PDO sends the text up to the NUL, so PostgreSQL never sees it. The rest of the text is not stored |
| path id that is not a ULID (3 values) | Laravel refuses it before any query: 404 |

The first version of two probes proved nothing: the proposal offered a day inside the window, so it answered 409 before saving the note, and the message had no fake assistant. Both were corrected before the fix. The table is from the corrected run.

After the review, four more tests (6 cases), run before their fixes. 29 of 35 passed on PostgreSQL and 31 on SQLite:

| Test | PostgreSQL | SQLite |
| --- | --- | --- |
| a "remember me" cookie with id `abc`, or one over `bigint` | 500, `SQLSTATE[22P02]` and `SQLSTATE[22003]` | 401, so it passed |
| a proposal whose list has a key that is not UTF-8 | 500, `Malformed UTF-8 characters` | the same |
| two different bodies with bytes that are not UTF-8, same key | 200, the first answer again | the same |
| sign-in with a list in `email` or `brand` | 500, `Array to string conversion` | the same |

While fixing: `PersonalAccessToken` was `final` at first, and 412 tests failed because `Sanctum::actingAs` mocks the class.
