# What needs an answer comes first (#71)

The owner opened `/both` on the live demo and did not see that Morgan had something to answer: three notices filled the phone, and the visit was under them. The plan was approved in chat on 2026-12-21. App only: no API change.

## What changed on the list

- A visit whose `allowed_actions` list `accept_proposal` comes first, under "Needs your answer". On a phone its card has the proposal's title, its deadline and a "Choose a date" button. On a wide web window it stays a row, since the pane beside it has the dates.
- A notice that asks for an answer (`dates_offered`, `answer_reminder`) is not drawn when its visit is in the list. Its words never change, so it went on asking after Morgan answered or Dana withdrew the dates. If its visit is not among the ones loaded, it stays in view.
- Of the other notices, the newest is in view and the earlier ones are behind one button, such as "2 earlier notices".
- While a visit needs an answer, the phone's list groups the others too, under "Coming up" and "Earlier". With nothing to answer it has no groups, as before.

## Before and after

The local API, with four or five notices made through real offers, answers and a withdrawal. Browser: the desktop app's own.

| Before | After | After Morgan picked |
| --- | --- | --- |
| ![Before](answer-first/before-both-1440.jpg) | ![After](answer-first/after-both-1440.jpg) | ![Picked](answer-first/after-pick-1440.jpg) |

## Checks

| What | Result |
| --- | --- |
| `/both` at 1440 x 860, nothing scrolled | The button ends at 375 px and the assistant's tray starts at 584 px, inside Morgan's phone |
| `/both` at 1440 x 720 | The card and its button are clear of the tray |
| Morgan picks a date and goes back to the list | Nothing on the list asks for an answer |
| Dana withdrew the dates of one visit | Its old "Dana can't make…" notice is not drawn, and "Dana can make it after all" is |
| A window of 375 x 667 | The card and its button are clear of the tray ([picture](answer-first/after-375.jpg)) |
| Wide window, 1440 | The visit to answer, then the news, then the others |
| Quillmoor on `/both`, 1440 x 789 | The same, with its colors and font ([picture](answer-first/after-quillmoor-1440.jpg)). "1 earlier notice" opens the rest |

Tests came first and were seen failing. Five breaks made on purpose in the new code each failed at least one.

## Review

One separate reviewer read the change and found nothing of high severity.

- Fixed: after a failed refresh, a row can be from before an offer, so its notice was hidden with nothing in its place. Now only a row that asks for an answer hides it.
- Fixed: a test could pass before the notices were drawn.
- Left: with two visits to answer, both buttons read "Choose a date" to a screen reader. The top of each card has its own name and opens the same visit.
- Left: with no visits loaded, "Try again" hides such a notice while it loads.

## Not checked

iOS and Android, a screen reader, Safari and Firefox.
