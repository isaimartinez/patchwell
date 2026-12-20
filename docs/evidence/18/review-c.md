# Review of #18, PR C

PR C: the app's rows 8 and 10 and the four new notices, the seeded history, the metric's SQL, and the proposal expiry switch on by default (plan steps 8 and 9). The diff is `feat/18-app-and-metric` against PR B's branch, `feat/18-assign-pro`.

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- None.
### Medium
- `apps/mobile/src/app/visits/[id]/index.tsx:79` (correctness, integration): the visit screen asked for the list and the notices again only on a 404, which is the pro's way out of an expired proposal. The customer reaches row 8 by a check of the open proposal or by a late answer that gets 409 `proposal_closed`, and neither asked for the notices (the 409 path in `use-change.ts:67` asked only for the list). Failure: the customer has Dana's proposal open as the deadline passes; the check shows row 8; they tap back to a list that still says "Waiting for you", with no "Time to answer ran out", until the app regains focus. Fixed in 8990fdb: a change of the visit's status or notice on screen asks for both, with no rule about row 8, and a 409 with a visit also asks for the notices. Two tests were seen failing first (`Unable to find an element with role: heading, name: Time to answer ran out`).
- `apps/mobile/src/app/visits/[id]/index.tsx:409` (architecture): on the customer's side, row 8 arriving from a check swapped the status tag with no fade, while `identity.md` asks for the new label to fade in and the pro's side already does it (`pro-visit.tsx:61`). Failure: the tag jumps from "Waiting for you" to "Looking for a pro" with no status motion and no `reducedFade`. Fixed in 8990fdb: the screen tracks the tag's label as `ProVisit` does, and a test with reduce motion off and on was seen failing first (`Unable to find an element with testID: visit-tag`), then again with the fade turned off on purpose (`- opacity: 0; + opacity: 1;`).
### Low
- `apps/api/app/Console/Commands/AssignPro.php:33` (architecture, correctness): the refusal said "the app does not show row 10 yet", which this PR makes false. Failure: with the switch turned off on the live demo, an operator reads that the app is missing when the switch is the reason. Fixed in 55c9c32: it says row 10 and its notice are off with the switch, with the test changed first and seen failing (`... was not printed.`).
- `apps/api/config/patchwell.php:46` (correctness): no test held the switch's new default of on, since `phpunit.xml` pins it off for every test. Failure: the default put back to `false` passes every test, and production, which sets no value, stops expiring proposals. Fixed in 55c9c32: a test reads the config with the variable unset, seen failing with the default set to `false` on purpose (`Failed asserting that false is true.`).

## Dismissed
- `docs/metrics/reschedule-handshake.sql:1174` (correctness): `original_date <= :today - 7` counts a visit whose 7th day is today, though it could still be completed later that day. Reason: section 2 defines the cut as leaving out visits "less than 7 days ago", and the SQL follows those words; the metric is read for a closed period, so a run on the morning of a visit's 7th day is an edge of the reading time, not a wrong rule. A stricter cut would change the metric's definition, which the approved plan fixed.
- `apps/mobile/src/components/visit-row.tsx:27` (architecture): the app keeps a list of notice codes that keep the window. Reason: it extends the check that was already there for `pro_kept_date` with one code, and the reviewer rated it low for that reason; moving the decision to the API changes the contract and belongs in its own ticket.
- `apps/mobile/src/__tests__/visit-list-test.tsx:544` and `visit-screen-test.tsx:728` (correctness): the assertions that the released visit and the old pro's dates are gone test the fake API, not the app. Reason: true, and intended: the API removes the visit and hides the proposal (PR B's tests prove it), and the app holds no rule there to test. The notice parts of the same tests do test app code and were seen failing.
- The whole diff (architecture): about 900 changed lines without the generated page, over the "under 400" guide. Reason: about half is tests and fixtures; the rest is the seeded history and the metric's SQL that the plan put in this last PR, and the owner approved #18 as three PRs.

## Fixes applied
- 55c9c32 fix(api): the assign-pro refusal names the switch, and a test holds its default on (#18)
- 8990fdb fix(mobile): refresh the list and notices when a visit changes on screen, and fade the customer's tag (#18)
- 7a881d6 docs: the PR C review fixes in the evidence and the agent log (#18)

After the fixes: `scripts/gate.sh` ends `GATE GREEN`, with 733 API tests and 464 app tests.
