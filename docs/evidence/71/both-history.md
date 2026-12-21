# One side of /both took the other side back (#71)

Found on 2026-12-21 in a rehearsal on the live demo, after #72 to #80 were merged. With Morgan's visit open, Dana sent an offer, and Morgan's side went back to the list. The frames of a tab share one browser history, so a step back in one frame can undo a step of the other. No data was affected.

The fix: inside a frame, the app writes no steps to the browser's history and takes none.

## Checked

In Chrome, 1375 px wide, on a local API with a freshly seeded database.

| What | Before, on the live demo | After, local |
| --- | --- | --- |
| Dana sends an offer with Morgan's visit open | Morgan's side goes to the list | Morgan stays, and the offer appears there: `both-history/offer-arrives.jpg` |
| The pro taps back with the customer's visit open | The customer's side goes back too, seen on both brands | It stays, both brands |
| Each side's own back buttons | Work | Work |
| Morgan accepts, and both sides show the new date | Works | Works, Patchwell |
| The browser's Back on `/both` | Not checked | Leaves `/both` for the picker |
| Outside `/both`: the browser's Back and the app's back button | Not checked | Work |

## Seen failing

With each part of the fix taken out, its test failed: writing steps, taking steps, doing it outside a frame, doing it on iOS and Android, and not calling it when the app opens. The test for taking steps did not exist at first: that part could be removed with every test green, so one was added.

## Not checked

- Safari and Firefox.
- After a step back outside `/both`, Chrome's own label for the tab kept the earlier screen's title while `document.title` was right. It comes from #80 and is left as it is.
