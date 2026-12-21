# UI evidence for #71, pull request 2: the glass

Checked on 2026-12-21 in Chrome on macOS, with the API on this machine and a freshly seeded database. The branch was joined locally with the other three small branches of #71, so the shots show all four.

| Check | Result | Evidence |
| --- | --- | --- |
| What scrolls under the tray is blurred, not readable through it | pass | Before (`main`), then after: ![](pr2/before-tray.png) ![](pr2/after-tray.png) |
| An arrived `Enter` leaves no transform | pass | `motion-test.tsx`, seen failing first: 10 tests in 7 files |
| Entering still rises 8 px and fades over `enter` | pass in Jest | `motion-test.tsx`: "a list item fades in and rises 8 px, over duration.enter" |
| Reduced motion only fades | pass in Jest. Browser: unverified, it needs the macOS setting | `motion-test.tsx`: "with reduced motion, a list item only fades, over duration.quick" |

Native draws a solid tray, so nothing changes there: unverified on a device.

## Review

Three separate reviewers read the four branches together. They found nothing to fix in this one.
