# iOS evidence for #46

A Debug build of the Patchwell brand on the iOS Simulator, iPhone 18 Pro, from `feat/46-ios-fixes`. The API ran from the same branch on a freshly seeded SQLite database with `scheduling-assistant` on. A local proxy between the app and the API could hold a request, answer 500, or let a request reach the API and then close the connection with no answer, and it logged each request's `Idempotency-Key`. Days were filled and the assistant switched off or on for Morgan by changing that scratch database.

Two runs on 2026-12-19:

- **03:27 to 03:35 UTC**, on commit `176360c`: criteria 1 and 2, and criterion 3 before the scroll.
- **17:11 to 17:16 UTC**, with the scroll the owner asked for after the first run (the commit after `176360c`): criterion 3 again, Reduce Motion, and the tap on empty space.

| Criterion | Result | Evidence |
| --- | --- | --- |
| 1. Chat with the keyboard open: one tap on a chat button does its job, and a tap on empty space still closes the keyboard | pass. With the keyboard open, one tap on "Move to Saturday" on a draft card moved the visit from December 24 to December 26: the proxy logged one confirm request, and the keyboard stayed open. After a 503 ("I can’t answer right now…"), one tap on "Pick a date yourself" opened the picker. In the second run, with the keyboard open over an empty chat, one tap on the chat's empty space closed it | ![](ios/1-card-keyboard-open.png) ![](ios/1-card-one-tap-moved.png) ![](ios/1-buttons-keyboard-open.png) ![](ios/1-pick-yourself-one-tap.png) ![](ios/1-empty-space-keyboard-open.png) ![](ios/1-empty-space-one-tap-closed.png) |
| 2. Switched off, a confirmed draft shows "Done…" and the notice names the date that stands, without "Nothing has changed" | pass. Switched off for Morgan, the chat has no composer and says "Your Thursday, December 31 visit stands, and you can do this without it." After confirming a draft made before: "Done. Dana is coming Tuesday, December 29." and right under it "Your Tuesday, December 29 visit stands, and you can do this without it." | ![](ios/2-switched-off-draft.png) ![](ios/2-switched-off-confirmed.png) |
| 3. In the picker with a long list, after a tap on "Move to …" that ends in "taken" or no answer, the sentence is in view next to the button without scrolling up, with drop-in motion (a fade with reduced motion) | pass for where the sentence is, with the scroll; see below. The motion was checked in Jest, not by eye on the device | ![](ios/3-taken-scrolled.png) ![](ios/3-no-answer-scrolled.png) ![](ios/3-taken-scrolled-reduced-motion.png) |

## Criterion 3, before and after the scroll

**First run, the sentence moved above the button only.** With the last day of the list picked (`3-picked-bottom.png`), the move answered "taken". The sentence was in view without scrolling up, but at the bottom of the screen: its last line was cut at the edge and the button was pushed below it (`3-taken-after-tap.png`). After no answer the sentence was fully in view, but the button needed to try again was below the edge (`3-no-answer-after-tap.png`). Before #46 the button was in view and the sentence was not; this was the other way round. The owner chose to add a scroll.

![](ios/3-picked-bottom.png) ![](ios/3-taken-after-tap.png) ![](ios/3-no-answer-after-tap.png)

**Second run, with the scroll.**

- **Taken:** Dana's Thursday, December 31 was picked at the bottom of the list, then filled in the database. After the tap, the card says "Taken", and the screen scrolled so the whole sentence, "Thursday, December 31 was just taken. Your Tuesday, December 29 visit still stands, so pick another when you’re ready.", and "Pick a date first" under it are both in view (`3-taken-scrolled.png`).
- **No answer:** with Wednesday, December 30 picked, the proxy let the move reach the API and dropped the answer. The app sent three requests with one key (`01c859c3…`), 0.5 s apart, then showed "We didn’t hear back. Try again to make sure it went through." with "Move to Wednesday, December 30" right under it, both in view (`3-no-answer-scrolled.png`). With the proxy letting requests through, that button sent the same key again and the screen showed "Done. Dana is coming Wednesday, December 30."
- **Reduce Motion on** (set in the simulator's accessibility settings, app relaunched): Tuesday, December 29 picked at the bottom and filled, then the tap. The end state is the same, with the whole sentence and the button in view (`3-taken-scrolled-reduced-motion.png`). Reduce Motion was turned off again afterwards.

## Not verified

- **On the device, whether the scroll animates with Reduce Motion off and jumps with it on, and whether the sentence drops in or fades.** Both runs only took still screenshots, which show the end state. Jest covers both: `scrollToEnd` is called with `animated: true`, or `false` with reduced motion, and the sentence's own `Enter` uses the fade with reduced motion (`docs/evidence/46/tests-seen-failing.md`).
- Offline, because the simulator shares the Mac's network.
- Haptics, because the simulator does not vibrate.
- Android and a real phone.

## Seen, not part of #46

- In Debug builds a LogBox toast, "Open debugger to view warnings.", sits over the bottom of the screen after a launch. Metro logs Reanimated's warning that a component's "opacity" "may be overwritten by a layout animation". It was already logged in the first run; whether it comes from a #46 change or was there before is **unverified**. The toast was dismissed before each screenshot. LogBox runs only in development builds.
- The first attempt of the second run showed no scroll, because Metro had been started with `CI=1` and never rebuilt after the edit. See `docs/agent-log.md`.
