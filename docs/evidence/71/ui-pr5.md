# UI evidence for #71, pull request 5: the visits beside the open one

Checked on 2026-12-21 in Chrome on macOS, with the API on this machine and a freshly seeded database for each brand. The app runs in an iframe of exactly the size named.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 12. From 1024 px, the visits stay on the left, grouped, and the open one is on the right and marked | pass, both brands at 1440 px, Patchwell at 1024 px. No sideways scroll | ![](pr5/patchwell-1440-customer.png) ![](pr5/quillmoor-1440-customer.png) ![](pr5/patchwell-1024.png) |
| 13. Every flow still works there: the picker, a move, the sheets, the pro's days | pass. The move was made for real on both brands, and its row followed on the left | ![](pr5/patchwell-1440-picker.png) ![](pr5/patchwell-1440-moved.png) ![](pr5/quillmoor-1440-moved.png) ![](pr5/patchwell-1440-sheet.png) ![](pr5/patchwell-1440-pro.png) |
| 14. Under 1024 px and on native nothing changes | pass at 375 px on both brands. Native in Jest only | ![](pr5/patchwell-375.png) ![](pr5/quillmoor-375.png) |

Eight rules were broken on purpose, one at a time. Six failed a test at once. The seventh, going back from the picker to the same visit, was a branch the next line already covered, so the branch was removed. The eighth, leaving no earlier visit under the open one, had no test: it has one now, seen failing.

Reduced motion: this change adds no motion. Offline, loading and error states come from the same list as before, tested in Jest; by eye on a wide window: unverified.

## Review

Two separate reviewers read the change. Confirmed and fixed, each with a test seen failing first unless noted:

- A tap on the visit already open threw away what was picked there. It leaves it alone now.
- The browser's Back left the app after switching visits. It goes to the visit before now. Seen in Chrome too, twice in a row.
- The row could show a newer date than the pane for up to 30 seconds. The tap asks for the visit again.
- Offline, with no list yet, the pane showed loading blocks. It stays empty and the list says why.
- The open row had an outline, which `identity.md` keeps for a proposed date. Its date tile is in the brand's color now (no test; seen in the Quillmoor customer shot, the other shots were taken before this).
- "Back to your visits" could reopen a visit that is gone, from rows in the cache. It waits for a fresh list (no test).
- The list and the visit are landmarks now, so a screen reader can jump between them (no test).

Left as it is:

- While "Ask for a person" is sending, the list beside it can still be tapped. Coming back and asking again would record a second request.
- Opening `/visits` asks for the list twice.
- After switching visits on a wide window and then narrowing it, "Visits" goes to the visit before, not to the list.
