# Review of #13, criterion 6 (PR C)

Three reviewers ran from their agent files in `.claude/agents/`, read-only with Read, Grep and Glob: correctness, architecture and integration. They had the plan, the ticket and the diff. I checked every finding against the code before sorting it.

## Confirmed
### High
- None.
### Medium
- `docs/system-design.md:226` (architecture): the data diagram said `original_date` is "set by booking or by the customer's own change", while section 1 defines it as the date at the pro's first attempt. Failure: a customer change after a pro's move inside the window (#15) would reset the date the metric depends on. Fixed in 3a00edd: it follows the visit until the pro's first attempt, then stays.
- `apps/api/tests/Race/IdempotencyRaceTest.php:107` (architecture, correctness): the two processes were ordered by fixed sleeps counted from each boot, and test 2 compared a lock release in one process with a timestamp in the other. Failure: on a busy CI runner the retry can take the key first, or record its insert before the first records its rollback. A correct run then fails; it never passes wrongly. Fixed in 50b2102: the retry starts on a signal sent after the first request's key insert, and every ordering holds by construction. Without the signal, 2 of 3 runs failed.
### Low
- `.github/workflows/api.yml:57` (integration): the race tests skip themselves on any connection but pgsql, and nothing in the PostgreSQL step failed on a skip. Failure: if the PostgreSQL settings stopped reaching PHPUnit, criteria 5 and 6 would go unchecked while CI stayed green. Fixed in 50b2102: `PATCHWELL_REQUIRE_RACE_TESTS=1` in that step turns a skip into a failure, seen failing on SQLite.
- `docs/system-design.md:445` (architecture): section 7 said a waiting retry "gets the same response" with no exception, while test 2 proves that after a failed first request the retry runs as a new request. Failure: the design and the tested behavior differed. Fixed in 3a00edd.
- `docs/system-design.md:33` (correctness): the owner's decision was dated 2026-12-18, the UTC date, while the project's dates are Mexico City's (2026-12-17). Failure: a wrong date in the record. Fixed in 3a00edd and in #25's body.

## Dismissed
- `apps/api/tests/Support/RaceRequestCommand.php` (architecture): a file outside step 11's list, plus the `original_date` design change. Reason: the command is test-only and needed to run the request through the kernel. The design change records the owner's answer to #25. The PR says both.
- `apps/mobile/src/api/client.ts:88` (integration): only accept is raced; decline and handoff are not. Reason: all three go through the same middleware, which does not depend on the route. The test proves the middleware.
- `apps/api/tests/Race/IdempotencyRaceTest.php:63` (architecture): `eventCount()` repeats a helper of `ProposalRaceTest`. Reason: a nit with no failure; the names already differ.

## Fixes applied
- 3a00edd docs: the original date follows the visit until the pro's first attempt
- 50b2102 test(api): race tests start on a signal and cannot skip in CI
