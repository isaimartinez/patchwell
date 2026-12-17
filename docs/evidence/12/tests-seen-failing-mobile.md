# Mobile tests seen failing, #12

Each test was run against an empty stub before the code was written. Commands run in `apps/mobile`.

| Test | Command | Failure |
| --- | --- | --- |
| api client: signs in with an email and keeps the token in memory | `npx jest src/__tests__/api-client-test.ts` | Error: Not built yet |
| api client: sends the token on every request after sign-in | `npx jest src/__tests__/api-client-test.ts` | Error: Not built yet |
| api client: asks for the next page with the cursor the API sent | `npx jest src/__tests__/api-client-test.ts` | Error: Not built yet |
| api client: sends the Idempotency-Key it is given with a handoff | `npx jest src/__tests__/api-client-test.ts` | Error: Not built yet |
| api client: makes a new key each time | `npx jest src/__tests__/api-client-test.ts` | Error: Not built yet |
| api client: turns problem+json into an error with its status, code and title | `npx jest src/__tests__/api-client-test.ts` | Expected constructor: ApiError, Received constructor: Error |
| api client: ends the session on a 401 | `npx jest src/__tests__/api-client-test.ts` | rejects.toMatchObject: Received [Error: Not built yet] |
| api client: signs out with DELETE and forgets the token | `npx jest src/__tests__/api-client-test.ts` | Error: Not built yet |
| sign in: offers one button per sample person and nothing else | `npx jest src/__tests__/sign-in-test.tsx` | Unable to find an element with text: Who’s using the app? |
| sign in: signs in with the person’s email and opens their visits | `npx jest src/__tests__/sign-in-test.tsx` | Unable to find an element with role: button, name: Continue as Dana, pro |
| sign in: stays on sign-in and says so when it fails | `npx jest src/__tests__/sign-in-test.tsx` | Unable to find an element with role: button, name: Continue as Morgan, customer |
| sign in: sends a signed-out person back to sign-in | `npx jest src/__tests__/sign-in-test.tsx` | Unable to find an element with text: Who’s using the app? |
| visit list: draws each of the customer’s visits from the labels the API sent | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with text: Thursday, January 14 |
| visit list: shows the pro who the visit is for | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with text: For Morgan |
| visit list: loads the next page with the cursor when the list reaches its end | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with text: Thursday, January 14 |
| visit list: shows still blocks while the visits load | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with accessibility label: Loading your visits |
| visit list: tells a customer with no visits what will show up | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with text: No visits booked |
| visit list: tells a pro with no visits what will show up | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with text: No visits yet |
| visit list: says the visits could not load, and tries again | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with text: We couldn’t load your visits. Nothing about them has changed. |
| visit list: opens a visit when its row is tapped | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with role: button, name: /Thursday, January 14/ |
| visit list: signs out and goes back to sign-in | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with role: button, name: Sign out |
| visit screen: draws the customer’s visit from what the API sent | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with text: Thursday, January 14 |
| visit screen: draws the pro’s visit with the customer and their window | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with text: Morgan |
| visit screen: greys out a blocked action and shows the API’s reason under it | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with role: button, name: Change the date |
| visit screen: shows only actions the app knows and never offers a date change yet | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with role: button, name: Change the date |
| visit screen: tells the customer nobody came, with only "Ask for a person" | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with text: Nobody came |
| visit screen: shows the pro a passed date read only | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with text: Date passed |
| visit screen: shows a completed visit read only | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with text: Completed |
| visit screen: shows a cancelled visit read only | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with text: Cancelled |
| visit screen: shows still blocks while the visit loads | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with accessibility label: Loading this visit |
| visit screen: says the visit could not load, and tries again | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with text: We couldn’t load this visit. Nothing about it has changed. |
| visit screen: goes back to sign-in when the token is no longer valid | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with text: Who’s using the app? |
| ask for a person: asks first, and "Not now" sends nothing | `npx jest src/__tests__/ask-person-test.tsx` | Unable to find an element with role: button, name: Ask for a person |
| ask for a person: records the request with a key, says a person will read it, and confirms with a haptic | `npx jest src/__tests__/ask-person-test.tsx` | Unable to find an element with role: button, name: Ask for a person |
| ask for a person: retries a lost response with the same key | `npx jest src/__tests__/ask-person-test.tsx` | Unable to find an element with role: button, name: Ask for a person |
| ask for a person: says what still stands when it fails, with a haptic, and a new tap gets a new key | `npx jest src/__tests__/ask-person-test.tsx` | Unable to find an element with role: button, name: Ask for a person |
| ask for a person: slides the sheet up 8 px as it enters | `npx jest src/__tests__/ask-person-test.tsx` | Unable to find an element with role: button, name: Ask for a person |
| ask for a person (reduced motion on): the sheet only fades, a press does not scale, and the flow still works | `npx jest src/__tests__/ask-person-test.tsx` | Unable to find an element with role: button, name: Ask for a person |
| motion: a list item fades in and rises 8 px, over duration.enter | `npx jest src/__tests__/motion-test.tsx` (written after the code; seen failing with `Enter` starting at progress 1, then restored) | Expected {"opacity":0,"transform":[{"translateY":8}]}, Received {"opacity":1,"transform":[{"translateY":0}]} |
| motion (reduced motion on): a list item only fades, over duration.quick | `npx jest src/__tests__/motion-test.tsx` (same break) | Expected {"opacity":0,"transform":[{"translateY":0}]}, Received {"opacity":1,...} |
| motion: a press scales to 0.97 and springs back | `npx jest src/__tests__/motion-test.tsx` (seen failing with the reduced-motion check inverted in `PressableScale`, then restored) | Expected {"transform":[{"scale":0.97}]}, Received {"transform":[{"scale":1}]} |
| motion (reduced motion on): a press does not scale | `npx jest src/__tests__/motion-test.tsx` (same break) | Expected {"transform":[{"scale":1}]}, Received {"transform":[{"scale":0.97}]} |
| ask for a person (reduced motion on), second check: the sheet does not move | `npx jest src/__tests__/ask-person-test.tsx` (seen failing with `Enter` ignoring reduced motion, then restored) | Expected "translateY": 0, Received "translateY": 8 |
| offline: writes the time data was loaded the way the screens do | `npx jest src/__tests__/offline-test.tsx` (written after the code; seen failing with a 24-hour clock, then restored) | Expected "2:40 pm", Received "14:40" |
| offline: keeps the visit on screen offline, says when it was loaded, and turns changes off | `npx jest src/__tests__/offline-test.tsx` (seen failing with the banner never shown, then restored) | Unable to find an element with text: /^You’re offline\. This is from .../ |
| offline: keeps the list on screen offline and says when it was loaded | `npx jest src/__tests__/offline-test.tsx` (same break) | Unable to find an element with text: /^You’re offline\. This is from .../ |
| offline: says a visit never loaded offline shows up with signal, and asks nothing of the API | `npx jest src/__tests__/offline-test.tsx` (seen failing with the paused check removed, then restored) | Unable to find an element with text: You’re offline. This visit shows up when you have signal. |
| offline: turns sign-in off while offline | `npx jest src/__tests__/offline-test.tsx` (seen failing with the buttons ignoring the connection, then restored) | Received instance is not disabled |
| offline: takes online and offline from NetInfo on iOS and Android | `npx jest src/__tests__/offline-test.tsx` (seen failing with `watchOnline` doing nothing, then restored) | Expected false, Received true |

## Review fixes

| Test | Command | Failure |
| --- | --- | --- |
| retry: tells a lost answer from an answer the API sent | `npx jest src/__tests__/retry-test.ts` | Expected false, Received true (a bug in the app counted as a lost answer) |
| retry: retries a read with no answer or a server error, at most twice | `npx jest src/__tests__/retry-test.ts` | Expected true, Received false (stub) |
| retry: retries a change only when no answer came back, at most twice | `npx jest src/__tests__/retry-test.ts` | Expected true, Received false (stub) |
| api client: keeps the current visit that a 409 sends | `npx jest src/__tests__/api-client-test.ts` | toMatchObject: Expected visit {...}, Received visit null |
| visit screen: says the visit could not load after two retries, and tries again (changed: 500 three times) | `npx jest src/__tests__/visit-screen-test.tsx` | Before the retry rules: React Query's default 3 retries reached the 4th reply, so no error showed. With the stub rules: Expected length 3, Received length 1 |
| visit screen: retries a request that got no answer | `npx jest src/__tests__/visit-screen-test.tsx` | With the stub rules (no retry): Unable to find an element with text: Thursday, January 14 |
| visit screen: says a visit that is not there is not available, without retrying, with a way back | `npx jest src/__tests__/visit-screen-test.tsx` | Unable to find an element with text: This visit isn’t available. |
| visit list: says the visits could not load, and tries again (changed: 500 three times) | `npx jest src/__tests__/visit-list-test.tsx` | Before the retry rules: Unable to find an element with text: We couldn’t load your visits… (default retries reached the good reply) |
| visit list: keeps the rows when the next page fails, and tries again | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with text: We couldn’t load more visits. |
| visit list: keeps the rows when a refresh fails | `npx jest src/__tests__/visit-list-test.tsx` | Unable to find an element with text: We couldn’t refresh your visits. |
| ask for a person: cannot be closed or tapped again while it is sending | `npx jest src/__tests__/ask-person-test.tsx` | Received instance is not disabled ("Not now" while sending) |
| ask for a person: keeps the key when no answer came back, even when tried again by hand | `npx jest src/__tests__/ask-person-test.tsx` | expect(new Set(keys).size): Expected 1, Received 2 |
| ask for a person: shows the visit as it is now when the API answers 409, and says why | `npx jest src/__tests__/ask-person-test.tsx` | Unable to find an element with text: This visit changed. Nothing was sent. |
| ask for a person: says offline that it needs signal to send, true whether or not it was sent | `npx jest src/__tests__/ask-person-test.tsx` | Unable to find an element with text: You’re offline, and this needs signal to send. |
| offline: says a visit never loaded offline shows up with signal (changed: exactly one offline note) | `npx jest src/__tests__/offline-test.tsx` | Expected length 1, Received length 2 (“This shows up when you have signal.” and “This visit shows up…”) |
| offline: turns sign-out off while offline, so the token is revoked once there is signal | `npx jest src/__tests__/offline-test.tsx` | Received instance is not disabled |
| motion: the sheet fades out over duration.quick when it closes (reduced motion off and on) | `npx jest src/__tests__/motion-test.tsx` | Unable to find an element with testID: ask-person-overlay (the sheet had no overlay that stays to fade; also seen failing after the fix with the overlay removed at once, below) |
| motion: the links in the top bar scale when pressed, like every other button | `npx jest src/__tests__/motion-test.tsx` | Unable to find an element with testID: press-scale |
| retry: does not retry a read the API refused, or a bug in the app | `npx jest src/__tests__/retry-test.ts` (passed against the stub, which never retries; seen failing with every ApiError retried, then restored) | Expected false, Received true |
| visit screen: tells the customer nobody came, with only "Ask for a person" (changed: `blocked_actions: []`, no "Change the date") | `npx jest src/__tests__/visit-screen-test.tsx` (the app already drew only what the API sent; seen failing with "Change the date" drawn whenever there is a notice, then restored) | expect(queryByText('Change the date')).toBeNull(), Received <Text>Change the date</Text> |
| ask for a person: cannot be closed or tapped again while it is sending (changed: waits for "Sending…" first) | `npx jest src/__tests__/ask-person-test.tsx` (seen failing with closing allowed while sending, then restored) | Received instance is not disabled |
| visit list: keeps the rows when a refresh fails (changed after the first run: refetch started inside act without awaiting it) | `npx jest src/__tests__/visit-list-test.tsx` (seen failing with the old list logic, then restored) | Unable to find an element with text: We couldn’t refresh your visits. |
| visit list: keeps the rows when the next page fails, and tries again | `npx jest src/__tests__/visit-list-test.tsx` (seen failing again with the old list logic) | Received <Text>We couldn’t load your visits. Nothing about them has changed.</Text> (expected none) |
| motion: the sheet fades out over duration.quick when it closes (reduced motion off and on) | `npx jest src/__tests__/motion-test.tsx` (seen failing after the fix with the overlay removed at once, then restored) | Unable to find an element with testID: ask-person-overlay |

## Status label (the owner's answer to the review's open question)

| Test | Command | Failure |
| --- | --- | --- |
| visit list: draws the status in the words the API sent (new) | `npx jest src/__tests__/visit-list-test.tsx -t "words the API sent"` | Unable to find an element with text: Finding you a new pro |
