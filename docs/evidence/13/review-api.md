# Review of #13, API (PR A)

Three reviewers ran in their own subagents, each read-only, with the plan, the ticket and the diff: correctness, architecture and integration. They ran as general-purpose agents told to read their role file, because this session started before the agent files existed. I checked every finding against the code before sorting it. Findings about the app half went to the app review (`review-app.md`).

## Confirmed
### High
- None.
### Medium
- `apps/api/app/Actions/AcceptProposal.php:105` (all three reviewers): the deadlock retry did not run over HTTP. The Action's `DB::transaction(..., 3)` runs inside the idempotency middleware's transaction. At that depth Laravel rolls back to the savepoint and throws, and the routing pipeline turns the error into a response. Failure: a deadlock on PostgreSQL answered 500 `server_error` instead of being retried, against design section 6. The same holds for `DeclineProposal.php:70`. Fixed in 52eed34: when a failed response carries a concurrency error, the middleware rethrows it and its own transaction runs the whole request again, up to `patchwell.transaction_attempts` (3). `tests/Race/IdempotencyRetryTest.php` was seen failing first: one deadlock answered 500.
- `apps/api/tests/Support/RaceCommand.php:46` (correctness, architecture): the race tests printed only the problem code. A loser stopped by the PHP check looked the same as one stopped by the conditional update. Failure: if the second process started late, a test passed with `openAt` removed from the update, so criterion 5 could pass by luck. Fixed in 1b0882f: `RaceCommand` reports the guard that stopped the loser, and each test asserts `status_guard`. With the status condition removed on PostgreSQL, all three fail. No race here can isolate the version guard on its own; that comes with #15 and #17.
- `apps/api/app/Http/Resources/ProposalResource.php:59` (architecture): the date the pro could not make was worked out from the visit's current `last_move`. Failure: once #15 or #17 moves the visit again, an accepted proposal's `title` names the wrong day, although a closed proposal "stays for the record". Fixed in 5a57699: the proposal stores `missed_date`, set by `ProposeDates`. The new test (the title survives a later move) failed first with "Sunday, December 27".
- `apps/api/database/seeders/DemoSeeder.php:71` (integration): the seeded proposal's deadline is 24 hours after the seed runs. Failure: a demo started a day after seeding has no proposal to answer, and Dana's two offered days stay held. Criterion 9 holds only if the seed runs within 24 hours of the demo. Fixed in cdccd3e as a documented step: `apps/api/README.md` says to re-seed less than 24 hours before a demo. The deadline itself follows rule 7 and was not changed.
### Low
- `apps/api/.env.example:1` (integration): `PATCHWELL_RESCHEDULE_HANDSHAKE` is read in `config/patchwell.php` but missing from the example. Failure: whoever sets up the API cannot see the switch exists. Fixed in cdccd3e.
- `docs/system-design.md:333` (integration): the "Main shapes" example still showed `pro` without `first_name`, and a proposal without `title`, its three labels or `parts`. Failure: a client written from that example misses fields. Fixed in 995d596, which also says where the deadlock retry runs.
- `apps/api/app/Http/Requests/AcceptProposalRequest.php:37` (architecture): `messages()` has no value-type docblock, unlike `rules()`. Failure: none in behaviour; Larastan level 6 passed. Fixed in cdccd3e.

## Dismissed
- `scripts/gate.mjs:37` (correctness): "no CI workflow runs the race tests on PostgreSQL". Reason: `.github/workflows/api.yml` runs `composer test`, which includes the `Race` suite in `phpunit.xml`, a second time on PostgreSQL 17.
- `apps/api/tests/Feature/Proposals/AcceptProposalTest.php:210` (integration): "the flag tests cannot fail today, and nobody saw them fail". Reason: they guard the rollback in section 13 against a future check. Each was seen failing with a Pennant check added to the Action (`tests-seen-failing-api.md`, rows for "turned off").
- `apps/api/app/Actions/ProposeDates.php:30` (architecture): no flag check, an `InvalidArgumentException` that becomes a 500, `proposal_already_open` for a late proposal, and no eager loads. Reason: no endpoint calls it in #13, only the seed. #17 puts it behind an endpoint and handles all four; the PR lists them for #17.
- `apps/api/app/Features/RescheduleHandshake.php:24` (architecture): `resolve()` is true for every pro, so there is no "internal accounts first" step. Reason: nothing reads the flag until #17, which owns the rollout.
- `apps/api/config/patchwell.php:29` (architecture): `note_length` is not used, and the column width repeats 280. Reason: the note is only written by the seed today. #17 validates it with the config value.
- `apps/api/app/Actions/AcceptProposal.php:65` (correctness): accept leaves `original_date` as it was. Reason: the design's metric defines it as the date at the pro's first attempt, and the test says so. The PR asks the owner to confirm.
- `apps/mobile/src/api/types.ts:28` and `apps/mobile/src/app/visits/[id].tsx:29` (integration): the app lacks `first_name` and `parts`, and treats any `pending` proposal as open. Reason: these belong to the app PR, where they are being fixed.
- PR size (architecture): about 2,300 changed lines in `apps/api` without the lockfile, more than half of them tests and published Pennant files. Reason: not a defect. The plan named the risk, the owner chose three PRs, and the PR says so.

## Fixes applied
- 995d596 docs: the example visit carries the #13 fields; where the deadlock retry runs
- 52eed34 fix(api): retry a deadlocked request in the idempotency transaction
- 1b0882f test(api): race tests assert which guard stopped the loser
- 5a57699 fix(api): the proposal keeps the date the pro could not make
- cdccd3e docs(api): the handshake switch, re-seeding before a demo, a docblock
