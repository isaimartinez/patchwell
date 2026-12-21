# UI evidence for #71, pull request 4: both sides at once

Checked on 2026-12-21 in Chrome on macOS, with the API on this machine and a freshly seeded database. The branch was joined locally with the other three small branches of #71, so the shots also show the new tray, glass and confirmed moment. The page runs in an iframe of exactly 1440 × 900.

![](pr4/both-sides.gif)

The GIF is five screenshots of one real run, in order.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 9. Both people on one page, each in a real app with its own session | pass, both brands | ![](pr4/patchwell-1440-both-start.png) ![](pr4/quillmoor-1440-both-start.png) |
| 10. A change saved on one side shows on the other with no tap | pass. From the tap on "Offer 2 dates" to Morgan's row saying "Waiting for you": 167 ms. From the tap on "Move to" to Dana's screen changing: 105 ms. One run each, on this machine, where there is no network in between | The GIF |
| 11. The page says what it is and is not | pass | The small print between the phones |
| At 1024 px, the narrowest window that gets the page, each app is 322 px wide with nothing cut off | pass, Patchwell | ![](pr4/patchwell-1024-both.png) |
| Under 1024 px it goes to the picker, which does not offer it | pass at 375 px | `both-sides-test.tsx` too |
| Someone not in the brand's sample people is not signed in | pass in Jest | `both-sides-test.tsx` |

Each rule was broken on purpose once and its test seen failing: no announcement, any name signs in, wide everywhere, no guard while saving, listening on native.

Reduced motion: the frames enter with `Enter`, whose reduced fade is tested in `motion-test.tsx`. Browser: unverified, it needs the macOS setting. Native: the page does not exist there.

## Review

Three separate reviewers read the four branches together. Confirmed and fixed here, each with a test seen failing first unless noted:

- A change heard while this app was saving, or while the assistant was answering, was dropped for good. The open visit now asks again once nothing is being saved.
- The API's queue writes a notice just after it answers, so the other side could ask too early. It asks for the notices again 4 seconds later.
- An open date picker did not hear about the other side's change. It asks again now.
- `?as=` signed someone in over an open session. It leaves that session alone now.
- The test did not check what each frame opens. It does now.
- At 1024 px the frames were narrower than a 320 px phone (checked by eye, above), and `/both` said nothing when offline (no test; unverified by eye).

Left as it is: six reloads of `/both` in a minute meet the sign-in limit, 5 a minute for each person. The app then says it could not sign in.
