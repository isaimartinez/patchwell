# Review of #15

PR A, the API (`feat/15-move-api`). Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- None.
### Medium
- `apps/api/config/patchwell.php:36` (integration): `customer-move` was on by default, while the app on `main` draws an allowed `change_date` as a disabled button with no reason (`apps/mobile/src/app/visits/[id].tsx`, `Actions`). Failure: with PR A merged before the app's PR, every customer in row 1 sees a dead, greyed "Change the date". Fixed in e1eb17e: the switch ships off by default (`.env.example` too) and `phpunit.xml` turns it on for the tests; the app's PR turns the default on.
- `docs/system-design.md:405` (integration): the move paragraph named only `option_unavailable` and `visit_not_movable`. Failure: a `pd_` move that loses the visit's version answers 409 `visit_changed`, and a `po_` id can answer 409 `proposal_closed`, so an app built from the paragraph could draw either as "Taken". Fixed in cf4e746: the paragraph lists every 409 and says the visit in the answer tells which case it is.
### Low
- `apps/api/app/Actions/MoveVisit.php:101` (correctness and architecture, both): the move raised the visit's version and then updated the days, while `ProposeDates` holds the days and then raises the version. Failure: on PostgreSQL, a customer moving to a day the pro offers at the same moment deadlocks until PostgreSQL aborts one, a stall of at least a second and a retry. Reproduced by a new race case that forces the interleaving and reads `pg_stat_database.deadlocks` (three runs out of three failed). Fixed in 71b3d25: days first, in id order, then the visit.
- `apps/api/tests/Feature/Visits/MoveOptionsTest.php:117` (correctness): the "date passed (row 12)" case also fell past the cutoff, so it passed with the row 12 branch removed. Failure: deleting `datePassed` in `VisitActions::for` would go unnoticed by the new tests. Fixed in 1ebfcab: the case asserts the visit's `blocked_actions`, seen failing with the branch disabled.
- `docs/system-design.md:449` (integration and correctness): `visit_not_movable` was described as "no pro, final state, or past the cutoff", but it is also the answer for the date passed, a late proposal waiting for #18 and the flag off. Failure: an app that maps the code to the table's words would give the wrong reason. Fixed in cf4e746.
- `docs/system-design.md:670` (integration): with the flag off and a proposal open, a `pd_` id answers `option_unavailable`, not the `visit_not_movable` the section promised. Failure: the same request gets a code the design does not list. Fixed in cf4e746 by documenting that rule 11 is checked first, which is the behavior criterion 6 needs.

## Dismissed
- `apps/api/app/Visits/VisitActions.php:63` (architecture): a late proposal hides `change_date` without a blocked reason. Reason: deliberate and written in section 7; any reason given now would describe what #18 decides (expiry releases the pro). Until #18 the visit has only "Ask for a person", as for row 12.
- `apps/api/app/Visits/VisitActions.php:116` (integration): the first `customer-move` lookup for a customer writes to `features` inside a POST's transaction, and two first lookups at once could abort it on PostgreSQL. Reason: every client path reads the visit (`GET`, no transaction) before it can move it, and that read stores the value first; the failure needs two first-ever lookups for one customer inside two concurrent POSTs. Not reproduced. #16 should keep reading the visit before confirming a draft.
- `apps/api/database/seeders/DemoSeeder.php:28` (integration): the seed cannot fill a day between loading the list and tapping it. Reason: the demo has one customer by design; the race test fills the last place with two real customers on PostgreSQL, and the evidence fills the counter on the server between the two calls, which is what another customer's booking does.
- The diff size (architecture): about 500 changed lines of API code, over the 400 guideline. Reason: the approved plan already splits the ticket into this API PR and the app PR; the rest of the diff is tests (about 900 lines) and docs.
- `docs/STATUS.md` missing from this PR (architecture). Reason: the plan touches it once, in the last PR of the ticket.

## Fixes applied
- 71b3d25 fix(api): take the days before the visit when moving it
- 1ebfcab test(api): tell row 12 from row 2 when move-options answers 409
- e1eb17e chore(api): ship customer-move switched off until the app's picker
- cf4e746 docs: every 409 the move can answer, and the flag's default

After the fixes, on cf4e746: Pest on SQLite 241 tests (232 passed, 9 race tests skipped), on PostgreSQL 241 (240 passed, 1 SQLite-only skip), the four move races passed three runs in a row, and `GATE GREEN`.
