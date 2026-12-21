# UI evidence for #71, pull request 3: the confirmed moment

Checked on 2026-12-21 in Chrome on macOS, with the API on this machine and a freshly seeded database. The branch was joined locally with the other three small branches of #71.

| Check | Patchwell | Quillmoor |
| --- | --- | --- |
| 375 px, as the pro sees it | ![](pr3/patchwell-375-moved.png) | ![](pr3/quillmoor-375-moved.png) |
| 1440 px, both people right after the move | ![](pr3/patchwell-1440-both-moved.png) | ![](pr3/quillmoor-1440-both-moved.png) |

- The stitch follows `identity.md`: 8 px dashes, 6 px gaps, 3 px thick, between two 8 px dots. `motion-test.tsx`: "draws the old date small and the new one large, joined by 8 px dashes between two dots (#71)", seen failing first.
- The timings did not change: the thread draws in `state`, the new date fills in `quick` from 150. The tests of both, and of reduced motion, pass unchanged. Reduced motion in the browser: unverified, it needs the macOS setting.
- Screen readers still hear one sentence: "Moved from … to …".
- Night colors: unverified by eye. They come from the same roles as before.
- Native: unverified on a device.

## Review

Three separate reviewers read the four branches together. Confirmed and fixed: the weekday goes with the word, in mono, as `identity.md` draws it (WAS SUN, NOW THU). The month under the number is an addition to the plan: a move can cross into another month, as the Quillmoor shots do.
