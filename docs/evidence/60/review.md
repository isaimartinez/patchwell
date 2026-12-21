# Review of #60

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- None.
### Medium
- None.
### Low
- `apps/mobile/src/app/visits/[id]/reschedule.tsx:211` (all three): the bar still shrank on a send (the sentence left while "Sending…"), on clearing the only pick, and when an inside pick swapped "Nothing moves yet …" for the shorter "This moves right away …". Scrolled to the end, the browser then pulls the days down, and the comment claimed otherwise. Failure: a pick or send at the end of the scroll moves the days under the next tap. Fixed in ad59259: the bar keeps the tallest height it had; the comments now say only what holds. Seen in the browser: bar 137 px and days still through all of those states.
- `apps/mobile/src/app/visits/[id]/reschedule.tsx:126` (correctness, integration): after a several-day `option_unavailable`, the button stayed enabled until the days came back, with the gone day still picked. Failure: a quick second tap sends the same days again and gets the same 409. Also the kept picks ignored whether the way was still allowed. Fixed in ad59259: the button waits for the reload, and the picks stay only when the way is allowed.
- `apps/mobile/src/app/visits/index.tsx:41` (correctness): "Back to your visits" uses `router.replace('/visits')`, which mounts a new list; its first focus was skipped, and the cached rows were fresh for 30 s. Failure: after the picker's 404, the list still showed the visit that is gone. Seen in Jest: the new list drew the cached row. Fixed in f27dff8: the list and its notices ask on every mount.
- `apps/mobile/src/__tests__/pro-reschedule-test.tsx:1097` (architecture): the final form of the `overflow-anchor` test had not been seen failing. Failure: a change that drops the style could pass unseen. Fixed without a code change: run with the style turned off on purpose, it failed; recorded in `tests-seen-failing.md`.

## Dismissed
- `docs/STATUS.md:109` and `docs/evidence/60/` (architecture, integration, correctness): not in the diff and untracked. Reason: the reviewers read a diff saved before 94fa458 and 082263c, which commit the evidence and the STATUS lines.
- Whole branch (architecture): over 400 changed lines. Reason: a soft limit; the app code and tests are 417 lines, most of them tests. The PR says so.
- `apps/mobile/src/app/visits/[id]/reschedule.tsx:145` (integration): if the reload after a several-day 409 fails, the old days stay and a send repeats the 409. Reason: nothing is sent twice in effect (a new key, the same refusal), the API's message is shown each time, and a failed reload of days is the screen's existing behavior on any refetch.
- `apps/mobile/src/__tests__/offline-test.tsx:150` (architecture): new and never seen failing. Reason: it guards behavior that was right before and stays right; `tests-seen-failing.md` says so.

## Fixes applied
- ad59259 fix(mobile): the pro's bar only grows, and waits for the days after a 409
- f27dff8 fix(mobile): ask for the visits and notices when the list opens anew
