# Review of #18, PR B

PR B: another pro takes the visit, and the daily check (plan steps 6 and 7). The diff is `feat/18-assign-pro` against PR A's branch, `feat/18-proposals-expire`.

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- None.
### Medium
- `apps/api/app/Actions/AssignPro.php:73` (correctness, integration): the assignment kept the visit's `last_move`, and `VisitResource` sends it to every viewer. Only `proposal` was hidden from the new pro. Failure: Dana moves the visit inside its window, then offers dates; the offer is declined or expires; `patchwell:assign-pro` gives it to Kai. Kai's app reads `last_move.by = 'pro'` as his own move and shows "You moved it to Thursday, December 24", and with the switch off the customer reads "Kai moved it to …" with Dana's reason and note. Fixed in 1b7530a: the update clears `last_move`, with a test seen failing first ("Failed asserting that an array is null.").
### Low
- `apps/api/app/Console/Commands/AssignPro.php:32` (architecture): the command assigned a pro with the expiry switch off, when neither the row 10 notice nor the stored notice is written. Failure: run on the live demo before PR C, a customer who asked for another pro sees a new pro's name with no word why, and the released pro loses the visit. Fixed in 1b7530a: the command refuses with exit 1 while the switch is off, with a test seen failing first ("Expected status code 1 but received 0.").
- `apps/api/app/Console/Commands/CheckBooked.php:37` (correctness): no test covered the filter on `scheduled` visits. Failure: with the line removed, a cancelled or completed visit on a pro's day counts as taking a place and the check reports a false difference, yet every test passed. Fixed in 93d42ca: a test with a cancelled and a completed visit on a pro's day, seen failing with the filter taken out.
- `docs/system-design.md:401` (integration): the list of rows that offer `message_assistant` left out row 10, which the API lists it for as row 1. Failure: the contract and the API disagree for a reader building against the design. Fixed in 1ed1889.

## Dismissed
- `apps/api/app/Actions/AssignPro.php:60` (correctness): without `--pro`, the pick reads room with a plain query and then takes the place with the conditional hold, so a booking in between makes it refuse instead of trying the next pro. Reason: it is a demo command a person runs, a refusal rolls everything back and says why, and running it again picks the next pro. The plan asks only that it refuse cleanly, which it does.
- The whole diff (architecture): about 880 changed lines without the generated page when reviewed, about 985 after the fixes, over the "under 400" guide. Reason: the app, seed, route and workflow code is about 376 lines and the rest is tests (about 427), evidence and docs; the owner approved #18 as three PRs, and splitting step 7 out would change that approved split.

## Fixes applied
- 1b7530a fix(api): assigning another pro drops the released pro's last move, and waits for the expiry switch (#18)
- 93d42ca test(api): the daily check counts only scheduled visits (#18)
- 1ed1889 docs: row 10 offers the assistant, the command waits for the switch, and what PR B's review found (#18)

After the fixes: `scripts/gate.sh` ends `GATE GREEN`, with 724 API tests and 448 app tests.
