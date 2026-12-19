# Review of #17

PR D: the app's offered dates and withdraw, rows 6, 9 and 11, and `pro-move` on by default (plan step 11). It also carries the fixes from PR C's review (`review-c.md`).

Three reviewers: correctness, architecture, integration. Every finding was checked against the code. verify-ui found one more (the last Medium).

## Confirmed
### High
- `apps/mobile/src/app/visits/[id]/index.tsx:59` (correctness): the pro's 15-second poll kept the old visit when the visit answered 404. React Query keeps `data` after a failed refetch, and the screen read `data` first. Failure: the customer asks for another pro while the pro has "Dates sent" open. The pro keeps seeing "is still yours" with an active "I can make … after all", and the withdraw answers 404 with "Your visit still stands. Try again." Fixed in c8019d4: a 404 on the poll or the withdraw shows "This visit isn't available." and stops the poll.
### Medium
- `apps/mobile/src/components/pro-visit.tsx:155` (all three): row 6 was read from `proposal.status === 'accepted'`, and the latest proposal stays accepted after the customer's own later move. Failure: the pro read "Morgan picked Tuesday, January 19" for a day Morgan chose herself, never one of the pro's dates. The API had nothing to tell the two apart. Fixed in aa8d397 (the API sends `last_move.picked_offer`) and c8019d4 (the app reads it). Seen failing, including the customer's move after an accept.
- `apps/mobile/src/theme/requests.ts:32` (architecture): the offer's limit of three and "Offer up to three" were typed in the app, while the API checks `patchwell.proposal.max_options`. Failure: a change to the API's limit would let the pro pick days the API refuses, or never reach the days it allows. Fixed in aa8d397 (`meta.offer` on `move-options`) and c8019d4.
- `apps/mobile/src/components/pro-visit.tsx:67` and `:179` (correctness, architecture): the withdraw's notes outlived the visit they were about. Failure: after an unanswered withdraw, the poll brought back the withdrawn visit with no button, still under "We didn't hear back. Try again." A `proposal_closed` note stayed above a later "Done. You moved it to …". Fixed in c8019d4: each note belongs to the visit it was written for.
- `apps/api/app/Visits/VisitActions.php:155` (verify-ui): a one-day window gave the pro `move_inside_window`, while the design says such a window has no day to move to (section 4). Failure: in a one-day row 11, "I can't make …" opened onto "No days with room". Fixed in aa8d397: no `move_inside_window` in a one-day window, and row 11's label drops "You can still move it inside …". The app greys "I can't make …" with the label, as the screens board's "Two offers used" draws it (c8019d4).
### Low
- `apps/mobile/src/components/pro-visit.tsx:24` (architecture, integration): "Dates sent" and the poll followed `proposal.status === 'pending'`. Failure: a proposal past its deadline, waiting for #18, read "is still yours" with a past deadline and was polled every 15 seconds until the nightly reset. Fixed in aa8d397 (the API reads it as closed to the pro) and c8019d4 (the app follows `withdraw_proposal` or `answer_needed`).
- `apps/mobile/src/components/pro-visit.tsx:90` (architecture): the tag's label swapped in one frame after the offer and the withdraw. Failure: the status change had none of the motion identity.md asks for ("The new label fades in"). Fixed in c8019d4, with `reducedFade` under reduced motion. Both tests were seen failing.
- `docs/system-design.md:741` (all three): section 13 still said `PATCHWELL_PRO_MOVE` stays off. Failure: the source of truth said production had the pro's side off. Fixed in aa8d397. It now also says that turning it off in production takes setting the variable in `infra/lib/patchwell-stack.ts` and a deploy, because the container caches its config when it starts.
- `apps/api/tests/Feature/SeedTest.php:194` and `phpunit.xml:43` (architecture, integration): both said the switch ships off. Failure: the test read as proof of what production runs. Fixed in aa8d397.
- `apps/mobile/src/testing/fake-api.ts:436` and `:397` (integration): the row-11 fixture had no `pro_kept_date`, and the row-6 fixture listed actions the API does not send. Failure: those tests ran on bodies the real server never returns. Fixed in c8019d4. After aa8d397 the API gives no `move_inside_window` in row 6, whose window is the picked day, so the fixture lists `propose_dates` only.

## Dismissed
- `apps/mobile/src/components/pro-visit.tsx:192` against the plan's step 11 (correctness): no greyed "Offer other dates" in row 11. Reason: the screens board's "Two offers used" has no such button. The plan was corrected in aa8d397.
- The whole diff (architecture): about 1,430 changed lines, plus PR C's fixes. Reason: the owner approved the ticket as four PRs, and about half of the lines are tests and fixtures.

## Fixes applied
- aa8d397 fix(api): what the pro's app needs to say the right thing, from the review of #17 PR D
- c8019d4 fix(mobile): the pro's visit follows the API after the review of #17 PR D

After the fixes: `scripts/gate.sh` ends `GATE GREEN`, with api at 644 tests and mobile at 440.
