# UI evidence for #71, pull request 1: the tray

Checked on 2026-12-21 in Chrome on macOS, with the API on this machine and a database seeded minutes before. The branch was joined locally with the glass, both sides and confirmed moment branches of #71, so the shots show all four. The app runs in an iframe of exactly 375 × 812 or 1440 × 900, because Chrome does not go under 500 px.

| Check | Result | Evidence |
| --- | --- | --- |
| The list's tray asks about a visit that can still move, not tomorrow's locked one | pass: "About Sunday, December 27" | ![](pr1/patchwell-375-list.png) |
| The chat opens on that visit | pass | ![](pr1/after-chat-375.png) |
| With no visit that can move, it keeps the first one it can ask about | pass in Jest only | `assistant-entry-test.tsx` |
| Quillmoor has no assistant, so no tray | pass | ![](pr1/quillmoor-375-list.png) |
| 1440 px | pass, seen in the customer's app on `/both` | Pull request "both sides" |

Motion: nothing new moves. Native: unverified on a device.

## Review

Three separate reviewers read the four branches together. They found nothing to fix in this one.
