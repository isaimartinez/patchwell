# Review of #12, app

Lines point at the code after the fixes where the fix moved them. Three reviewers: correctness, architecture, integration. Each ran in its own subagent with only the plan, the ticket and the app diff. They were general-purpose agents told to stay read-only, because this session started before the agent files existed; two of them used Bash for `grep` and `cat`, and nothing was changed. Every finding was checked against the code, the API of the first PR, and a run in Chrome.

## Confirmed
### High
- None.
### Medium
- `apps/mobile/src/components/ask-person-sheet.tsx:25` (all three): one intent could record two handoffs. Failure: "Not now" and the veil stayed on while sending, reopening reset the request, and the next confirm made a new key. A manual "Try again" after a lost answer also made a new key, while design section 11 says a lost response is retried with the same key. Fixed: the sheet cannot close while sending, and the key lives until a success or an answer from the API. Seen in Chrome: four sends, one key, one handoff (`ui.md`).
- `apps/mobile/src/query.ts:7` (correctness, integration): the app kept React Query's 3 retries for every error, and the tests turned retries off. Failure: a 404 showed the loading blocks for about 7 s, and a 429 sent 3 more requests in the same limit window. Fixed: only a network error or a 5xx is retried, at most twice, and the tests use the same rules (`retry-test.ts`).
- `apps/mobile/src/app/visits/[id].tsx:34` (integration): the 409 `visit_not_movable` body was ignored. Failure: after a 409 the screen kept the old actions and offered "Try again", which gets the same 409. Fixed: the visit in the 409 replaces the cached one, and the sheet closes with the error's title.
- `apps/mobile/src/__tests__/visit-screen-test.tsx:91` (integration): the row 12 test sent the old API shape, a blocked `change_date`. Failure: it did not prove "only Ask for a person". Fixed: it sends `blocked_actions: []` and asserts there is no "Change the date".
- `apps/mobile/src/components/ask-person-sheet.tsx:25` (architecture): the sheet was a `Modal` with no animation. Failure: it vanished at once on close, while `identity.md` says leaving fades out with `quick` and `easing.exit`. Fixed: an overlay that fades out, or uses `reducedFade` with reduced motion, and is tested both ways.
- `apps/mobile/src/components/visit-row.tsx:14` (architecture, integration, correctness): the app writes the status words ("Confirmed", "Looking for a pro"). Failure: criterion 3 asks for labels written by the server, but the API and design section 7 send `status` with no label. Raised in the PR; the owner chose a status label in the API. Fixed: the API sends `status_label` (#21, `6ad7ad3`), and the app draws it and keeps only the colour per status (`3-status-label-from-api.png`).
### Low
- `apps/mobile/src/app/visits/[id].tsx:63` (architecture): a 404 showed "We couldn't load this visit" with "Try again". Failure: retrying a 404 never works. Fixed: "This visit isn't available." with a way back to the list (`4-not-available.png`).
- `apps/mobile/src/components/offline-banner.tsx:10` (correctness): offline with nothing loaded showed two offline notes. Failure: seen in Chrome before the fix. Fixed: the banner shows only over loaded data (`8-offline-visit-not-loaded.png`). The sheet's offline copy said "nothing was sent", which a paused request could make false; it now says the request needs signal to send.
- `apps/mobile/src/app/visits/index.tsx:44` (architecture, correctness): "Sign out" stayed on offline. Failure: the token was never revoked while the device forgot it. Fixed: off while offline (`8-offline-list.png`).
- `apps/mobile/src/app/visits/index.tsx:60` (correctness): a failed refresh or next page put "We couldn't load your visits" above the loaded rows. Failure: the screen said nothing loaded while it showed rows. Fixed: the rows stay, with a short note and "Try again".
- `apps/mobile/src/components/top-bar.tsx:16` (architecture): the back link and "Sign out" had no press feedback. Failure: the press rule in `CLAUDE.md`. Fixed: they use the same press component as the other buttons.
- `apps/mobile/src/components/ask-person-sheet.tsx:60` (architecture): the veil's opacity and the retry delay were typed in components. Failure: "Values come from `src/theme`." Fixed: `veil` in `tokens.ts`, retry values in `theme/requests.ts`.

## Dismissed
- `apps/mobile/src/app/visits/[id].tsx:107` (architecture, correctness): "Your window" is hidden when the visit has a notice. Reason: it matches the approved screens, and the notice already carries the date.
- `apps/mobile/src/app/visits/[id].tsx:152` (architecture): `change_date` is drawn greyed even if it were allowed. Reason: the API never allows it in this ticket; #15 replaces this button with the real flow.
- `apps/mobile/src/query.ts:38` (architecture): the offline note formats the time the data loaded. Reason: it is not a visit date, and the API cannot know when the device last had signal.
- `apps/mobile/src/app/visits/[id].tsx:55` (integration): "A person has this visit" is not kept after leaving the screen. Reason: the API has no field for it yet; design section 7 adds it with #16.
- `apps/mobile/src/api/client.ts:47` (correctness): a 2xx with a body that is not JSON would count as a network error. Reason: every 2xx of this API has a JSON body or is a 204, which the client handles.
- `apps/mobile/src/__tests__/ask-person-test.tsx:284` and `api-client-test.ts:127` (correctness): tests that read the first frame or a swapped UUID. Reason: the fade is now tested by its end state, and the key's source is `expo-crypto`, which Jest cannot run; the Chrome run shows real keys.
- PR size (architecture): about 2,000 changed lines in `apps/mobile`. Reason: not a defect. The plan named it, the owner chose two PRs, and the PR says it.

## Fixes applied
- The fixes came before the app's first commit, so they are part of the `feat(app)` commit, not a separate one. Afterwards: `scripts/gate.sh mobile` GATE GREEN with 70 tests, and the app was walked again in Chrome (`ui.md`).
