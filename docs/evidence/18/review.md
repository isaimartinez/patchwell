# Review of #18

PR A: expiry and the reminder (plan steps 1 to 5).

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- None.
### Medium
- None.
### Low
- `apps/api/app/Http/Middleware/ExpireLateProposal.php:51` (correctness, architecture): the route's models were reloaded only when the middleware itself found a late proposal. Failure: the scheduler expires Dana's proposal after the route binding read the visit and before the middleware's query. The middleware finds nothing late, the old visit with Dana as its pro reaches the policy, and Dana's `GET /visits/{visit}` answers 200 instead of 404. Seen with a test that binds a stale visit (`Failed asserting that 2 is null.`). Fixed in 4e34e03: the bindings are reloaded on every request with a visit, which is a read only, so a stranger still causes no write.
- `apps/api/app/Actions/RemindProposal.php:35` (correctness): no test reached the Action's own `whereNull('reminded_at')` guard, because the command filters on it first. Failure: with the guard removed every test still passed, and two runs that overlap would each send a reminder. Fixed in a4ccf5f with a test that runs the Action twice, seen failing with the guard removed.
- `docs/system-design.md:523` and `apps/api/app/Visits/VisitActions.php:74`, `:142` (architecture, integration): the error table said a late proposal blocks a move "only while the expiry switch is off", and the comments said a request never reaches that branch with it on. Failure: an expiry that fails is reported and the request goes on, so with the switch on a move can still answer `visit_not_movable`. An app built from the table would treat that as impossible. Fixed in 4e93655: the table and the comments name that case.
- `docs/system-design.md:729` (architecture, integration): section 12 said every event's `brand` is the acting user's. `Reschedule Expired` has no user and takes the visit's brand. Failure: metric SQL written from the design that joins `users` on `user_id` would drop every expiry. Fixed in 4e93655.
- `apps/api/.env.example:67` (integration): the new switch `PATCHWELL_PROPOSAL_EXPIRY` was not listed next to the other switches. Failure: a local setup copied from the file never shows the switch exists. Fixed in 4e93655, listed as off.
- `docs/agent-log.md:263` (architecture): two tests that were wrong at first are in the evidence, but not in the agent log. Failure: the log misses what went wrong. Fixed in 4e93655, with the middleware's reload and the lead session's `cp` commands.

## Dismissed
- The whole diff (architecture): about 1,700 changed lines, of which about 490 are app, config, route and workflow code, over the plan's "about 400 without tests". Reason: the owner approved #18 as three PRs, and the plan named the size as a risk. About 810 of the lines are tests and about 400 are docs. Splitting PR A again would change the approved plan, so the PR description names the size instead.
- `apps/api/app/Actions/RemindProposal.php:24` (architecture): the reminder writes no analytics event. Reason: the approved plan decided it ("No event for the reminder. `reschedule_proposals.reminded_at` records it"), since section 12 lists none. The PR description lists it.
- `apps/api/app/Actions/ExpireProposal.php:37` and `RemindProposal.php:24` (architecture): the Actions do not check the expiry switch, each caller does. Reason: this is how #17 keeps flags out of the Actions, so the seed, the tests and a demo command can call them directly. Every caller in this PR checks the switch, with a test for each: the command, the middleware and `ListVisits`.

## Fixes applied
- 4e34e03 fix(api): reload the route's models on every request, not only after an expiry (#18)
- a4ccf5f test(api): one reminder when RemindProposal runs twice (#18)
- 4e93655 docs: when a late proposal still blocks, the brand of an event with no user, and the switch in .env.example (#18)

After the fixes: `scripts/gate.sh` ends `GATE GREEN`, with 681 API tests. The expiry race passed on the local PostgreSQL 15.12 before the fixes, which do not touch it.
