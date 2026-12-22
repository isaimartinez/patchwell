# A change on another device shows on its own (#71)

The owner had to refresh to see the other side's change. In one browser the apps already tell each other (`sync.ts`). Between two devices nothing did, unless a proposal was open. The plan was approved in chat on 2026-12-21. App only: no API change.

## What it does

`src/visits/use-polling.ts` has one timer for the app. Every 10 seconds it asks again for what is in view: the open visit, the list and its notices. The assistant's chat is not asked for.

- It skips a turn in the background, offline and while a change is being saved. A visit that answered 404 is not asked for again.
- On a phone the list rests while a visit covers it.
- One failed check says nothing. Once what is on screen is over a minute old, the list or the visit says that it could not be refreshed, with "Try again".
- `/both` now says that between two devices it takes about 10 seconds.

## Measured between two browsers

Local API and web app, Patchwell, 2026-12-22 UTC. Dana in Chrome, Morgan in the desktop app's browser at 1440 x 860. They share no storage and no `BroadcastChannel`. Nothing was touched on the side that waits. Times go from the tap to the change on the other screen.

| What | Seconds |
| --- | --- |
| Dana offers dates, and Morgan's list and open visit ask for an answer | 9.6 |
| The same with another visit | 3.9 |
| Morgan picks a date, and Dana's visit says so | 1.1 |

- **Reads in one minute, Morgan's wide window:** 18, six each for the visits, the notices and the open visit. The API's limit is 60 a minute per person, on all their devices. The list asks for each page it has loaded, so more than 20 visits cost more.
- **In the background:** no read in 11 seconds with the page hidden.
- **A date Morgan had picked** was still picked after a check.

Morgan's browser was not in front on the machine, so its page was told that it was visible (`document.visibilityState`). Chrome really was in front in the second round, and asked every 10.0 seconds. Before that round, its tab went 54 seconds without asking. Chrome counts a covered window as hidden, which would explain it, but this was not confirmed.

## On the live demo

Checked on 2026-12-22 from 02:41 to 02:43 UTC, on `2920531` (#84 and #87), with one offer and its answer on Patchwell:

| What | Result |
| --- | --- |
| `/both` at 1440 x 860, both brands, nothing scrolled | The visit to answer is first, and its button is clear of the assistant's tray |
| Dana offers dates in Chrome, and Morgan's list in the other browser asks for an answer | 2.4 s |
| Morgan picks a date, and Dana's visit in Chrome says so | 7.9 s |
| Dana's reads in Chrome | None failed |

Morgan's page was told that it was visible, as in the local check.

## Review

One separate reviewer. Four findings were reproduced with a failing test and fixed:

- An answer that was never heard back locked the pro's next dates. Now new dates start clean.
- The "Ask for another pro?" sheet, closed by a check, could open again by itself with the next dates, and hid the screen from a screen reader until then.
- A first load that failed went back to its loading blocks every 10 seconds.
- After "load more" failed, the list was never asked for again. Now it waits a minute at most.

Left as they are:

- A request that never ends stops the checks, since the app sets no time limit on a request.
- A 409 while the open days load can be covered for 10 seconds by a check already on its way.

## Tests

`src/__tests__/polling-test.tsx`, seen failing before the code. Eight breaks made on purpose: six failed a test. One showed that a test looked too early, and it fails now. The last, asking also for what no screen draws, changes nothing the tests can see.

## Not checked

iOS and Android, Safari and Firefox, a real phone beside a computer, and Quillmoor in the browser (the code has nothing of a brand).
