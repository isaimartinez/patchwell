# Tests seen failing, API (#13, PR A)

Each test was run before the code it covers existed, or with the code broken on purpose, and failed for the reason below. Commands run from `apps/api`. Messages trimmed to one line.

| Test | Command | Failure seen |
| --- | --- | --- |
| SchemaTest: keeps one open proposal per visit | `vendor/bin/pest tests/Feature/SchemaTest.php` | `no such table: reschedule_proposals` |
| SchemaTest: never offers the same day twice in one proposal | `vendor/bin/pest tests/Feature/SchemaTest.php` | `no such table: reschedule_proposals` |
| SchemaTest: indexes proposals by status and deadline | `vendor/bin/pest tests/Feature/SchemaTest.php` | `Failed asserting that an array contains [status, expires_at]` |
| DeadlineTest: the four rows of the table in section 3 (dataset of 4) | `vendor/bin/pest tests/Unit/DeadlineTest.php` | `Class "App\Visits\Deadline" not found` |
| ProposeDatesTest: holds each offered day, both deadline cases, two per pro, one open, writes Reschedule Proposed, 14-day limit accepted | `vendor/bin/pest tests/Feature/Proposals/ProposeDatesTest.php` | `Target class [App\Actions\ProposeDates] does not exist.` |
| ProposeDatesTest: refuses a full day, today, its own date, another pro's day; only the visit's pro until 12:00; keeps nothing when the event fails | same | `Failed asserting that 'Target class [App\Actions\ProposeDates] does not exist.' contains ...` (the expected exception was not thrown) |
| ProposeDatesTest: refuses a day more than 14 days after the visit's date | same, with `<= $last` removed from `ProposeDates` (file confirmed changed, then restored) | `Exception [App\Exceptions\ProposalRefused] not thrown.` (its first run failed on a missing day in the test scene, a test bug, so it was broken on purpose after the fix) |
| ShowVisitProposalTest: the customer's view of the open proposal, its labels and actions | `vendor/bin/pest tests/Feature/Visits/ShowVisitProposalTest.php` | `Failed asserting that null is identical to Array [id, status: pending, title: 'Dana can’t make ...` |
| ShowVisitProposalTest: "Waiting for you" in the list | same | `Failed asserting that null is identical to [code: answer_needed, label: 'Waiting for you']` |
| ShowVisitProposalTest: the pro's view, "Waiting for Morgan" | same | `Failed asserting that null is identical to '01ma37f746br...'` |
| ShowVisitProposalTest: answers open inside 48 hours | same | `Expected [accept_proposal, decline_proposal, request_person], actual [request_person]` |
| ShowVisitProposalTest: past the deadline, closed proposal kept for the record | same | `Failed asserting that null is identical to 'pending'` / `'withdrawn'` |
| ShowVisitProposalTest: option ids start with po_ | same | `Expectation value is not iterable.` |
| VisitActionsTest: rows 5, 5 inside 48 hours, 7, and needs_pro blocked with looking_for_pro | `vendor/bin/pest tests/Unit/VisitActionsTest.php` | `Failed asserting that two arrays are identical` (no proposal actions, no `looking_for_pro`) |
| AcceptProposalTest: 19 HTTP cases (the move, the counters, both events, 409 for each closed status and past the deadline, second tap, 422 per bad option id, 400, replay, wrong role and 404, server failure, flag off) | `vendor/bin/pest tests/Feature/Proposals/AcceptProposalTest.php` | `Expected response status code [200 / 409 / 422 / 400 / 403 / >=500] but received 404.` (no route yet) |
| AcceptProposalTest: moves the visit in one transaction of its own | same | `Failed asserting that 'Target class [App\Actions\AcceptProposal] does not exist.' contains "analytics is down"` |
| AcceptProposalTest: still takes an answer after reschedule-handshake is turned off | same, `--filter='turned off'`, with a Pennant check added to `AcceptProposal` (file confirmed changed, then restored) | `Expected response status code [200] but received 409.` |
| ShowVisitProposalTest and AcceptProposalTest: first names in `title`, `decline_label`, "Answer Dana’s dates first" and "Waiting for Morgan" (the scene now uses full names) | `vendor/bin/pest tests/Feature/Proposals tests/Feature/Visits/ShowVisitProposalTest.php` | `Expected 'Dana can’t make Thursday, December 24', actual 'Dana Fields can’t make ...'`; `Expected 'Waiting for Morgan', actual 'Waiting for Morgan Hale'` |
| DeclineProposalTest: 15 HTTP cases (keeps the date with no pro, the `looking_for_pro` notice and block, the list's notice, counters, the event, the released pro's 404, 409 for each closed status and past the deadline, accept after decline, 400 and replay, flag off) | same | `Expected response status code [200 / 409] but received 500. ReflectionException: Class "App\Actions\DeclineProposal" does not exist` |
| DeclineProposalTest: declines in one transaction of its own | same | `Failed asserting that 'Target class [App\Actions\DeclineProposal] does not exist.' contains "analytics is down"` |
| DeclineProposalTest: declines in one transaction of its own | same, `--filter='transaction of its own'`, with `DB::transaction` removed from `DeclineProposal` (file confirmed changed, then restored) | `Expected 'pending', actual 'declined'` |
| DeclineProposalTest: keeps everything as it was when the server fails | same, `--filter='server fails'`, with the event failure caught inside `DeclineProposal` (confirmed changed, restored) | `Expected response status code [>=500, < 600] but received 200.` |
| AcceptProposalTest: keeps everything as it was when the server fails | `vendor/bin/pest tests/Feature/Proposals/AcceptProposalTest.php --filter='server fails'`, both events' failures caught inside `AcceptProposal` (confirmed changed, restored) | `Expected response status code [>=500, < 600] but received 200.` |
| DeclineProposalTest: lets only the visit's customer decline | same, `--filter='only the visit'`, with `can:answer,proposal` taken off the decline route (confirmed changed, restored) | `Expected response status code [403] but received 200.` |
| DeclineProposalTest: still takes the answer with reschedule-handshake off | same, `--filter='turned off'`, with a Pennant check added to `DeclineProposal` (confirmed changed, restored) | `Expected response status code [200] but received 409.` |
| DateLabelsTest: a date's parts for the date chips (dataset of 2) | `vendor/bin/pest tests/Unit/DateLabelsTest.php` | `Call to undefined method App\Visits\DateLabels::parts()` |
| ShowVisitProposalTest: each option carries `parts` | `vendor/bin/pest tests/Feature/Visits/ShowVisitProposalTest.php` | `Failed asserting that two arrays are identical` (options had no `parts`) |
| ShowVisitProposalTest and ShowVisitTest: `pro` and `customer` carry `first_name` | `vendor/bin/pest tests/Feature/Visits` | `Failed asserting that two arrays are identical` (`first_name` missing from `pro` and `customer`) |
| ProposalRaceTest (3 tests, PostgreSQL 15 locally): two accepts; accept and decline at the same moment; a decline that read the proposal open after an accept committed | `DB_CONNECTION=pgsql ... DB_DATABASE=patchwell_test vendor/bin/pest tests/Race` | Written after the Actions, so they passed at once and were then broken on purpose, each time confirming the files changed and restoring them (`cmp` against a copy): |
| | status guard removed (`->openAt($now)` taken out of the close in `AcceptProposal` and `DeclineProposal`) | all 3 fail. Two accepts, and accept against decline: `Expected [ok, proposal_closed], actual [ok, visit_changed]` (the visit's version still stopped the second change). Decline after accept: `Expected decline => proposal_closed, actual 'crashed: ...'` (the decline went through the proposal and visit updates and only the day counter's check stopped it, with a 500) |
| | version guard removed (`where('version', ...)` taken out of `VisitVersion`) | all 3 pass: the status guard alone stops the second answer |
| | both guards removed | all 3 fail: `Expected [ok, proposal_closed], actual ['crashed: ', 'ok']` and `decline => 'crashed: ...'` |
| | restored | 3 passed |
| ProposalRaceTest on SQLite (not a failure, for the record) | `vendor/bin/pest tests/Race` | 3 skipped, with the reason stated in `beforeEach` |
| SeedTest: Morgan's visits in rows 1, 2, 5, 12 and 13 | `vendor/bin/pest tests/Feature/SeedTest.php` | `Failed asserting that two arrays are identical` (no visit on 2026-12-22 with `answer_needed`) |
| SeedTest: one open proposal from Dana with its two days held | same | `No query results for model [App\Models\RescheduleProposal].` |

## After review of PR A

| Test | Command | Failure seen |
| --- | --- | --- |
| IdempotencyRetryTest: retries the whole request after a deadlock, one change and one key | `vendor/bin/pest tests/Race/IdempotencyRetryTest.php` | `Expected response status code [200] but received 500. PDOException: SQLSTATE[40P01]: Deadlock detected` (the nested transaction threw, nothing retried) |
| IdempotencyRetryTest: 500 after three deadlocks in a row, no change and no key | same | `Failed asserting that 1 is identical to 3.` (the request ran once) |
| ProposalRaceTest (3 tests, PostgreSQL 15): each loser now reports what stopped it (`read`, `status_guard` or `version_guard`), and each test asserts `proposal_closed by status_guard` | `DB_CONNECTION=pgsql ... DB_DATABASE=patchwell_test vendor/bin/pest tests/Race/ProposalRaceTest.php`, with `->openAt($now)` taken out of the close in `AcceptProposal` and `DeclineProposal` (diff confirmed, files restored and compared with `cmp`) | two accepts, and accept against decline: `Expected [ok, 'proposal_closed by status_guard'], actual [ok, 'visit_changed by version_guard']`; decline after accept: `Expected 'proposal_closed by status_guard', actual 'crashed: '` |
| | same, with the pauses taken out of the test instead (restored) | two accepts and accept against decline still passed: the processes overlapped and the status guard stopped the loser. The third failed: `accept => 'proposal_closed by status_guard'` (the decline won). No run produced a loser stopped `by read`, so that case is asserted against but was not observed |
| AcceptProposalTest: keeps the accepted proposal's title after the visit moves again | `vendor/bin/pest tests/Feature/Proposals --filter='title after'` | `Expected 'Dana can’t make Thursday, December 24', actual 'Dana can’t make Sunday, December 27'` |
| ProposeDatesTest: holds each offered day (now also `missed_date`) | same, `--filter='holds each offered day'` | `Call to a member function toDateString() on null` |

## PR C

| Test | Command | Failure seen |
| --- | --- | --- |
| IdempotencyRaceTest (2 tests, PostgreSQL 15 locally): a retry during the first request waits and replays; a waiting retry runs the request itself when the first fails | `DB_CONNECTION=pgsql ... DB_DATABASE=patchwell_test vendor/bin/pest tests/Race/IdempotencyRaceTest.php`, before `tests/Support/RaceRequestCommand.php` existed | both: `crashed: Command "race:request" is not defined` |
| | same, once the command existed | both passed, three runs in a row: the middleware already waits and replays on PostgreSQL, so it was not changed |
| IdempotencyRaceTest: a retry during the first request waits and replays | same, with the `catch (UniqueConstraintViolationException)` branch taken out of `Idempotency` (diff confirmed, file restored and compared with `cmp`) | `Failed asserting that 500 is identical to 200.` (the waiting retry's insert failed once the first committed, and nothing replayed). The second test passed, as it should: its retry's insert succeeds |
| IdempotencyRaceTest: a waiting retry runs the request itself when the first fails | same, with `Idempotency` saving the failed response and committing its key instead of throwing `FailedRequest` (diff confirmed, restored, `cmp`) | `Failed asserting that 500 is identical to 200.` (the retry replayed the first's 500) |
| IdempotencyRaceTest: both tests, the overlap checks | same, with the test's pauses changed so the retry starts after the first request ended (`--start-after=4` and `5`; diff confirmed, test restored, `cmp`) | both fail on the timestamps: `Failed asserting that 1797554565.71 is less than 1797554563.72` (the retry read the key after the first request committed or rolled back), so neither test passes without a real overlap |
