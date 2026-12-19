# UI evidence for #17, PR C

Branch `feat/17-pro-move-app` at `cdd27c7`, Chrome on macOS, the app at 390 × 844, run on Fri Dec 18 17:06 CST 2026 (the demo's local date). The Expo web app ran on port 8097 against the API on port 8017, with a fresh `migrate:fresh --seed` and `PATCHWELL_PRO_MOVE=true` (off by default in this PR). Ports 8000 and 8081 belonged to other sessions. The queue is `database`, so `php artisan queue:work --stop-when-empty` ran after the move and before the notices were read.

The Chrome window kept its full width after `resize_window`, so the app ran in a 390 × 844 frame inside the tab, and every image is that frame.

PR C covers criteria 1 and 3 (the move inside the window) and 10 (notices), plus the picker's states. Offering dates, "Other days" and withdrawing are PR D.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. "I can't make …" opens the days with room and the fixed reasons, with an optional note (the inside part; "Other days" is PR D) | pass: Dana's Thursday, December 24 visit (row 1, window Dec 24 to 25) opens "When can you come?" with only Friday, December 25 under "Inside Morgan's window", the six reasons from the API, and "Note for Morgan (optional)". The button names what is missing: "Pick a date first", "Pick a reason first". Picking "Other" drops "(optional)" and the button reads "Add a note first" | ![](ui-c/1-visit.png) ![](ui-c/1-picker-entering.png) ![](ui-c/1-picker.png) ![](ui-c/1-day-picked.png) ![](ui-c/1-other-needs-note.png) |
| 3. "Move to …" moves at once with the reason; the customer sees the old and new dates, the reason and that it is still inside the window (row 3) | pass: with Bad weather and the note "A storm is due Thursday.", the bar read "This moves right away. Morgan will see your reason." and "Move to Friday, December 25". Back on the visit: Was and Now, "Done. You moved it to Friday, December 25." and "Morgan was told why." On the server the visit is on the 25th with `last_move.by: "pro"`, `inside_window: true`, `reason: "weather"`; after the move Dana's 24th had booked 0 and the 25th booked 2 of 3 (the counts before were not read); one `Visit Moved` with `initiated_by: "pro"`, `inside_window: true`, `reason: "weather"`. As Morgan, the visit shows "Dana moved it to Friday, December 25", "Friday, December 25 is still inside your window. **Bad weather.** “A storm is due Thursday.”" | ![](ui-c/1-picked.png) ![](ui-c/1-moved.png) ![](ui-c/2-customer-row-3.png) |
| 10. Notices at the top of the list, both roles | pass for the customer: Morgan's list opens with "Dana moved your visit to Friday, December 25" (`moved_by_pro`) and the seeded `dates_offered` notice. Dana has no seeded notices, so Dana's list shows no notice section. The pro's codes (`customer_picked`, `customer_declined`) were not produced in the browser: unverified here, Jest `visit-list-test.tsx` | ![](ui-c/2-customer-notices.png) ![](ui-c/2-pro-list-no-notices.png) |
| Row 11 (10 days out, a 3-day window, two withdrawn offers): the picker still opens with the inside days | pass: Dana's Monday, December 28 visit (window Dec 28 to 30, "You kept Monday, December 28. The dates you offered are closed.") opens the picker with Tuesday 29 and Wednesday 30 only | ![](ui-c/3-row-11-visit.png) ![](ui-c/3-row-11-picker.png) |
| A day that filled up after the list loaded: "Taken", nothing changes | pass: with the picker open, Dana's December 29 was set on the server from booked 0 to its capacity 3. "Move to Tuesday, December 29" answered 409; the app marked the 29th "Taken", kept the reason, cleared the pick and said "Tuesday, December 29 was just taken. Your Monday, December 28 visit still stands, so pick another when you're ready." The visit stayed on the 28th with no `last_move`, still one `Visit Moved`. The 29th was restored to booked 0 | ![](ui-c/5-picked-before-full.png) ![](ui-c/5-taken.png) |
| `pro-move` off: no "I can't make …" | pass: API restarted without the variable (the `.env` has it false). Dana's moved December 25 visit, which showed "I can't make Friday, December 25" with the flag on, shows only "You moved it to Friday, December 25", the details and no button | ![](ui-c/6-pro-move-off.png) |

## States of "When can you come?"

| State | Result | How it was reached | Evidence |
| --- | --- | --- | --- |
| Loading | pass: still blocks, no spinner | API stopped, the row-11 picker opened with nothing cached, captured while the read retried. Also Jest "opens from the visit at its own address, and shows still blocks while the days load" pass | ![](ui-c/state-loading.png) |
| Error | pass: "We couldn't load your days. Your visit hasn't changed." with "Try again". After the API was started again the same way (answered 401 to an unsigned `GET /visits`), "Try again" loaded the 29th and 30th | API stopped, picker opened with nothing cached | ![](ui-c/state-error.png) ![](ui-c/3-row-11-picker.png) |
| Offline | pass: "You're offline. This is from 5:09 pm, and changes need signal." over the last list, days, reasons and note turned off. Firing `online` brought it back | `navigator.onLine` set to false and `offline` fired in the app's frame, as #15 did | ![](ui-c/state-offline.png) |
| Saving | pass: "Moving…", the reasons and note turned off, the pick kept | Captured right after "Move to Wednesday, December 30" with the API stopped | ![](ui-c/state-saving.png) |
| No answer to the move | pass: "We didn't hear back. Try again to make sure it went through." The day, the reason and the button stay. The server still had the visit on the 28th. After the API came back, tapping the same button moved it once to the 30th (one more `Visit Moved`, two in all; afterwards the 28th had booked 0 and the 30th booked 1 of 3) | API stopped after the list loaded, then Move | ![](ui-c/state-move-no-answer.png) ![](ui-c/state-move-retried.png) |
| No days with room | unverified in the browser: Jest "says when the pro has no days with room, and what stays booked" | Not set up on the server in this run | |
| Past the cutoff from a 409 | unverified in the browser: Jest "past the cutoff, says why with the API's reason and offers the way back" | Needs a clock past 12:00 on the visit's day | |

## The move, as a GIF

![](ui-c/17-pro-move.gif)

Built with `ffmpeg` from the screenshots above (visit, picker, day picked, reason and note picked, Done with Was and Now), not with the extension's recorder, so nothing was downloaded. It shows the steps, not every animation frame. The visit frame was taken after a second fresh seed, in the same state as before the move.

## Compared with `docs/design/screens.html`

- "When can you come?": the heading, "Inside Morgan's window" with "Morgan already agreed to these days, so it moves right away.", "What happened?", "Note for Morgan (optional)" losing "(optional)" for Other, the gating labels and the bar "This moves right away. Morgan will see your reason." match. "Other days" is absent, as planned for PR C.
- "Moved, pro": Was and Now, "Done. You moved it to …" and "Morgan was told why." match.
- Customer row 3: "Dana moved it to …", "… is still inside your window. **Reason.** “note”" match.
- Differences: the design writes the weekday only ("Move to Friday"), the app the full date ("Move to Friday, December 25"), as in #15. The design's busy label is "Sending…"; the app's move says "Moving…".

## Seen on the way

- The seed queues its `dates_offered` notices; they are written only when a worker runs. Before the first `queue:work`, `notifications` was empty, so a deployed demo without a worker would show no seeded notices (unverified there).
- Dana has no seeded notices, so the pro's notice list was only seen empty.
- In Morgan's list, the moved visit's row shows only "Confirmed"; row 3 shows on the visit screen.
- After the row-11 move, "I can't make Wednesday, December 30" wrapped to two lines with the text left-aligned, unlike the one-line buttons (see `state-move-retried.png`).
- Offline, the button still reads "Pick a date first"; only the note at the top says why everything is off.
- The worktree had no `apps/api/.env`; it was copied from `.env.example` with a new key (ignored by git).

Reduced motion: Jest `pro-reschedule-test.tsx` "with reduced motion, the move still saves, and the stitch is drawn while the new date fades in" pass (1 passed, 22 skipped with `-t`). Browser: unverified (it needs macOS "Reduce motion" switched on by the owner).
