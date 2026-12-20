# Review of #17

PR C: the app's move inside the window, and notices (plan step 10).

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

The pro's picker is unreachable on the live demo until PR D turns `pro-move` on: with it off, the API gives the pro no action, so the app draws no "I can't make …". PR D also rewrites the picker. So the confirmed findings in the picker are fixed on PR D, in fc0c224, and each test was seen failing first (`tests-seen-failing-app.md`, "After the review of PR C").

## Confirmed
### High
- None.
### Medium
- `apps/mobile/src/app/visits/[id]/reschedule.tsx:105` (integration): every 409 `option_unavailable` read "was just taken" and kept the old days. Failure: the API sends that code for a full day, a day out of range, a day outside a window that changed, and a bad id. After the customer moved the visit while the pro's picker was open, each pick failed again with "was just taken". Fixed in fc0c224 (PR D): any `option_unavailable` reloads the days, and only the single day picked reads "Taken".
### Low
- `apps/mobile/src/visits/use-change.ts:11` (correctness): a 5xx on the pro's move said "Try again, or ask for a person". Failure: the pro has no `request_person`, so the sentence sends the pro to something the app never shows them. Fixed in fc0c224 with the pro's own sentence.
- `apps/mobile/src/app/visits/[id]/reschedule.tsx:57` (correctness): the route never looked at what the visit allows. Failure: a customer who opens the link sees the pro's screen with a blank name. The API still refuses what the customer cannot do. Fixed in fc0c224: with neither pro action allowed, the screen shows its not-available state.
- `apps/mobile/src/components/pro-visit.tsx:51` (correctness): `justMoved` was never cleared while the visit screen stayed mounted. Failure: opening the picker and going back without moving still read "Done. You moved it to …". Fixed in fc0c224.
- `apps/mobile/src/app/visits/[id]/reschedule.tsx:335` (correctness, architecture): no `KeyboardAvoidingView`. Failure: on iOS the keyboard can cover the note and "Move to …". Fixed in fc0c224 as `assistant.tsx` does. Unverified on a device.
- `apps/mobile/src/app/visits/[id]/reschedule.tsx:211` (correctness, architecture): the empty state ignored days outside the window. Failure: a pro with only outside days read "No days with room" while the API listed some. PR D draws those days under "Other days", and fc0c224 keeps the failure note visible when no inside day is left.
- `apps/mobile/src/components/visit-row.tsx:14` (architecture): `pro_kept_date` was drawn as a tag, not as the sentence the screens board shows. Failure: the visit's status was hidden behind a whole sentence. Fixed on PR D, which draws row 9 (4d2e9ce).
- `apps/mobile/src/api/types.ts:117` and `:83` (integration): `Notification.visit_id` was typed nullable, and `Proposal` had no `withdraw_label`. Failure: code written against the type branches on a null the API never sends, and cannot draw the withdraw button's words. Fixed on PR D (4d2e9ce and fc0c224).
- `apps/mobile/src/__tests__/pro-reschedule-test.tsx:502` and others (integration): fixtures used words the API never sends (the 403 and `visit_changed` titles, the cutoff label, the notification bodies). Failure: the tests passed on bodies the real server does not return. Fixed in fc0c224.

## Dismissed
- `apps/mobile/src/components/notice-list.tsx:18` (architecture, integration): the notice list is not behind `pro-move`. Reason: it only reads, and the design shows notices to both sides. The plan said the deployed app ignores notices; it now says the list goes live with PR C (cdd27c7).
- The whole diff (architecture): about 1,950 changed lines. Reason: the owner approved the ticket as four PRs.
- `docs/evidence/17/` (architecture): no UI evidence. Reason: the reviewers read the branch before verify-ui ran. It is now in `docs/evidence/17/ui-c.md`.
- `docs/evidence/17/tests-seen-failing-app.md:62` (architecture): most picker tests were seen failing only on the missing route. Reason: they were written before the screen existed and failed then, which is what the rule asks. The deliberate breaks covered the cases that passed for another reason.

## Fixes applied
- cdd27c7 docs: the plan's guards for #17 after the reviews of PR B and C
- fc0c224 fix(mobile): the picker reloads after option_unavailable, and the review of #17 PR C (on PR D)

After the fixes, `scripts/gate.sh` on PR D ends `GATE GREEN`, with mobile at 428 tests and api at 636.
