# Review of #17

PR A: the pro moves a visit inside the window, and notifications (plan steps 1 to 5).

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- None.
### Medium
- `apps/api/app/Http/Requests/MoveVisitRequest.php:40` (correctness): the note's required-if closure read `reason` with `enum()` before the reason was validated. Failure: a pro sending `"reason": ["other"]` got 500 `server_error` instead of 422 `validation_failed`. Seen with a new dataset case (`TypeError: RescheduleReason::tryFrom()`). Fixed in 2fbceb3.
- `apps/api/app/Actions/MoveVisit.php:216` (correctness): when two moves of one visit run at once, both give back the old day. On PostgreSQL the loser waits on that row, then finds `booked = 0`, and `ProDays` throws its broken-counter error before the version guard runs. Failure: the pro's move and the customer's move at once, on a visit whose old day books only it, answered 200 and 500 `server_error` instead of 200 and 409 `visit_changed`. Seen on the local PostgreSQL 15 with a new race test. Fixed in dd268a8: when the release finds nothing and the visit's version moved, the move answers `visit_changed`. The race was planned for PR B and moved here with the fix.
- `docs/system-design.md:460` (integration, correctness): the design said a day outside the window is always 409 `approval_required`. The code answers `option_unavailable` in row 11 and with the handshake off. Failure: an app built from the design would explain "needs the customer's answer" for a day it was never offered. The code is right, since the pro's list never shows such a day and nothing can be proposed. Fixed in the design in c576393.
### Low
- `apps/api/app/Actions/MoveVisit.php:222` (architecture, integration): every move by the pro rewrote `pro_tried_at`, which the design defines as the first attempt. Failure: a second move made the column hold the latest time; anything that reads its value, such as #18's metric, would be wrong. Fixed in 2fbceb3, with a test seen failing.
- `apps/api/tests/Feature/Notifications/NotificationsTest.php:125` and `:171` (architecture, correctness): "a 409 writes no notice" and "a refused answer tells nobody" could not fail, because every 409 is thrown before `notify()`. Failure: the plan's guard against a notice for a change that rolled back was unproven. Replaced in 9d324c4 by a test that rolls back after the notice was sent, seen failing with `afterCommit()` removed.
- `apps/api/app/Actions/ListNotifications.php:29` (found by verify-api, not a reviewer): notices written in the same second, as a worker draining its queue does, came back in random order, since ties were broken by a random UUID. Failure: "newest first" did not hold. Fixed in 9d324c4: a notice's id is a UUIDv7, so ties keep the order the notices were made in. Test seen failing.
- `docs/system-design.md:233` (integration): section 6 listed `last_move` without `to` and `inside_window`. Failure: someone working from section 6 would miss the field. Fixed in c576393.
- `docs/plans/17-plan.md:9` (integration): the plan put `next_cursor` at the top level; the code, the design and the app's `Page<T>` use `meta.next_cursor`. Failure: an app typed from the plan reads a cursor that is never there. Fixed in c576393.

## Dismissed
- The whole diff (architecture): the PR is about 1,980 changed lines against the "ideally under 400" goal. Reason: the owner approved the ticket as four PRs, and the plan named the size as a risk. About 790 of those lines are tests and about 330 are docs.
- `docs/evidence/17/` (architecture): no API evidence yet. Reason: the reviewers read the branch before verify-api had written it. It is now in `docs/evidence/17/api-a.md`.
- `docs/STATUS.md` (architecture): not updated. Reason: the open PR #42 is rewriting `STATUS.md` for `main`. Editing it here would conflict, so #17's status goes in after #42 merges.
- `apps/api/tests/Feature/Visits/ProMoveVisitTest.php:258` (correctness): the "server fails during the change" test makes analytics throw before `notify()`. Reason: it proves what it claims, that a failed change keeps everything as it was. Whether a notice survives a rollback after `notify()` is now its own test (above).

## Fixes applied
- 2fbceb3 fix(api): a reason that is not a string is a 422, and pro_tried_at keeps the first attempt
- dd268a8 fix(api): two moves of one visit at once answer 409 visit_changed, not 500
- 9d324c4 fix(api): notices keep their order within a second, and a rollback tells nobody
- c576393 docs: when option_unavailable wins, and last_move in section 6 (#17)

After the fixes: `scripts/gate.sh` ends `GATE GREEN`. On the local PostgreSQL 15 the whole suite passes (`548 tests, 547 passed, 1 skipped`, the skip is SQLite-only), and the five move races passed three runs in a row.
