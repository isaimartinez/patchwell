# Review of #17

PR B: the pro offers dates and withdraws them (plan steps 6 to 9).

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- `apps/api/app/Visits/VisitNotice.php:40` (all three reviewers): the new visit notice `pro_kept_date` was not behind `pro-move`, and the seed's row-11 visit meets its condition. Failure: once B merges, while PR C has not, the app on `main` gets a notice code it has no tone for. `VisitTag` passes `undefined` to `Tag`, `tones[undefined]` throws, and the seeded customer's and pro's visit lists crash on the live demo. Checked in `visit-row.tsx` and `screen-state.tsx` on the branch. Fixed in fabfa9d: the notice shows only while the visit's pro has `pro-move`. A test was seen failing first, and verified over HTTP with the flag off (`api-b.md`, "Recheck"). PR A adds no notice code, and the app on `main` already knows `withdrawn`, so A cannot crash it the same way.
### Medium
- None.
### Low
- `apps/api/app/Http/Resources/ProposalResource.php:35` (all three): the pro's labels ignored the proposal's status. Failure: after a withdraw or an accept, the pro read "Dates sent. … is still yours." and got a `withdraw_label` for a proposal that answers 409 `proposal_closed`. Fixed in fabfa9d: a closed proposal reads "You offered other days for …" and its `withdraw_label` is `null`. Seen failing, and checked over HTTP.
- `apps/api/tests/Feature/Proposals/ProposeDatesEndpointTest.php:307` and `WithdrawProposalTest.php:224` (correctness): the "no notice when the server fails" tests make analytics throw before `notify()`, so they could not fail on the notice. Failure: an offer or a withdraw that sent its notice before the commit would pass them. Fixed in 5ddefa4: the rollback test covers the move, the offer and the withdraw. While seeing it fail, the test itself showed two flaws, both fixed: the queue's connection was resolved before it turned `after_commit` off, and `catch (RuntimeException)` also swallowed Mockery's failures. The rollback test in PR A sets the switch before anything queues and asserts outside its `try`, so it is not affected.
- `apps/api/tests/Feature/Proposals/ProposeDatesTest.php:79` (correctness): "offers dates with pro-move off" asserted the shipped default instead of turning the flag off. Failure: PR D turns the default on, and the test would fail on its precondition. Fixed in 5ddefa4.
- `docs/system-design.md:347` and `:405` (integration): the sample proposal shapes did not list `withdraw_label`. Failure: a client typed from the sample misses the field. Fixed in 19e7c3e, which also writes down when `pro_kept_date` shows and the closed proposal's words.

## Dismissed
- `apps/api/app/Http/Controllers/ProposalController.php:29` (architecture): `store` loads the visit after the Action. Reason: the Action returns the proposal because the seed and the evals use it, and the controller only eager-loads `VisitResource::WITH` for the answer. Business rules stay in the Action.
- The whole diff (architecture): about 1,190 changed lines without the generated HTML. Reason: the owner approved the ticket as four PRs, and about 730 of these lines are tests.

## Fixes applied
- fabfa9d fix(api): pro_kept_date waits for pro-move, and a closed proposal offers no withdraw
- 19e7c3e docs: withdraw_label in the proposal's shape, and when pro_kept_date shows (#17)
- 5ddefa4 test(api): a rollback after the notice tells nobody, for the offer and the withdraw too

After the fixes, `scripts/gate.sh api` ends `GATE GREEN (only: api)` with 636 tests. On the local PostgreSQL 15, the whole suite with the races on 5ddefa4: `636 tests, 635 passed, 1 skipped` (the skip is SQLite-only).
