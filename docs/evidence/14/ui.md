# UI evidence for #14

## Part A: the app sends its brand at sign-in

Branch `feat/14-brand-api` at `3f4aee8`, run between 2026-12-18T03:25:49Z (the API check) and 03:26:47Z (the next logged time). The app on web (`npx expo start --web --port 8094`, `EXPO_PUBLIC_API_URL=http://localhost:8014/api/v1`, no `EXPO_PUBLIC_BRAND`) against part A's API on a fresh seed, in the desktop app's browser.

| Check | Result |
| --- | --- |
| "Continue as Morgan, customer" signs in against an API that now requires `brand` | pass: `POST /auth/token` answered 201 and the app opened "Your visits" with Morgan's six visits ([screenshot](ui/a-patchwell-visits.jpg)). Without `brand` the same call is 422 (`api.md`, 4.6), so the body carried it |
| The request body itself | Jest only (`api-client-test.ts`, `sign-in-test.tsx`): `{ email, brand: "patchwell" }`. The browser's network list showed the call and its status, not the body |

Part A changes no screen, so loading, empty, error and offline states and motion are unchanged and were not walked again here. Parts B and C walk the screens of #12 and #13 in both brands; part C's "Not covered" lists what was not walked.

## Part B: the brand configs

Branch `feat/14-brand-configs` at `3e9a31a`, 2026-12-18 between 03:51:46Z (the gate) and 03:52:52Z. The app on web (`npx expo start --web --port 8094 --clear`, `EXPO_PUBLIC_API_URL=http://localhost:8014/api/v1`, no `EXPO_PUBLIC_BRAND`, so the default brand) against part A's API on a fresh seed, in the desktop app's browser.

Part B moves Patchwell's values into `brands/patchwell/brand.json`, so a Patchwell build must look as it did. The one copy change is the "Ask for a person" sheet, which now names who sees the visit.

| Check | Result |
| --- | --- |
| Sign-in: wordmark, heading and sample people from the brand | pass ([screenshot](ui/b-patchwell-sign-in.jpg)). The page title is the brand's name. The wordmark is `Geist_700Bold` at `-1.4px`, and the loaded fonts are the four families of `brand.json`, read from the page |
| Visit list, the visit with dates to answer | pass ([list](ui/b-patchwell-visits.jpg), [dates](ui/b-patchwell-dates.jpg)). The first run showed the top bar's name in `Geist_700Bold`, a change part B had made without saying so; the review caught it. After the fix (`8051840`) and a restarted server (`CI=1` turns off Metro's reload, so the first server kept serving the old bundle), the top bar reads `Geist_600SemiBold` at 21px, as before #14. The list screenshot is from that second run |
| "Ask for a person" sheet | pass: "Someone from the Patchwell team will see this visit, …", the brand's `personTeam` ([screenshot](ui/b-patchwell-ask-person.jpg)) |
| The real web build (`npx expo export --platform web`) | pass: it bundles the four `.ttf` files from `brands/patchwell/fonts/` |
| An unknown brand stops the build | pass: `EXPO_PUBLIC_BRAND=nope npx expo export --platform web` exits 1 with `EXPO_PUBLIC_BRAND is "nope", which is not a folder in brands/. Known brands: patchwell` |
| A config that breaks the schema stops the build | pass: with Patchwell's day `primary` set to a green `#3A7D2B` and `strings.signInHeading` removed (restored afterwards), the same build exits 1 and lists `primary on background is 4.44:1, below 4.5:1`, two more pairs, and `colors.light.primary is green, yellow-green, yellow or orange (hue 109, saturation 49%)`. The output was cut at 7 lines, so the line about the heading was not seen |

Changes a Patchwell build does show, on purpose:

- The native splash and root background were `#4A2A6A` and `#EDEFEA` in `app.json`, values of the palette before Glass. They are now the brand's day `background`, `#EEF0F6`, the color the first screen already has. Native builds were not run: unverified on iOS and Android.
- The night glass fill is the brand's night `surface` at 66%, `rgb(26 29 43 / .66)`, where identity.md had `rgb(30 33 48 / .66)`. Night is off and no component reads `glass` yet, so nothing on screen changes; identity.md now gives the new value.

Loading, empty, error and offline states and motion are unchanged in this part; part C walks the screens of #12 and #13 in both brands. Reduced motion could not be checked in the browser; see part C's "Not covered".

## Part C: Quillmoor, and both brands' screens

Branch `feat/14-quillmoor` at `28f0030` (the Quillmoor folder on top of part B), 2026-12-18 between 04:07:17Z and 04:13:13Z. Two web builds of that commit against part A's API on port 8014, freshly seeded at 04:08Z, in the desktop app's browser:

- Patchwell: `npx expo start --web --port 8094 --clear`, no `EXPO_PUBLIC_BRAND`, so the default brand.
- Quillmoor: the same command on port 8096 with `EXPO_PUBLIC_BRAND=quillmoor`. (8095 was taken by the #15 session.)

Adding Quillmoor changed no hand-written code: its commit holds `brands/quillmoor/` and the regenerated `brands/index.generated.ts`, nothing else (`git show --stat`).

### The Quillmoor build

Read from the page: the title is "Quillmoor"; the loaded fonts are `SpaceGrotesk_700Bold`, `SpaceGrotesk_400Regular`, `SpaceGrotesk_600SemiBold` and `SpaceMono_400Regular`; the wordmark is the plain style, `SpaceGrotesk_700Bold` at `-0.6px` in `rgb(90, 31, 94)`, the day primary `#5A1F5E`. `npx expo config` with `EXPO_PUBLIC_BRAND=quillmoor` gives the name `Quillmoor`, the slug and scheme `quillmoor`, the bundle id and package `com.quillmoor.app`, and the splash and root background `#F3EFF2`.

Criteria 6 and 7 for Quillmoor: `npx jest src/__tests__/brand-schema-test.ts -t quillmoor` runs its 45 tests (schema, 21 contrast pairs in each theme, hue) and all pass. Its primaries are plum: `#5A1F5E` by day (hue 296, saturation 50%, 10.29:1 on the background) and `#EBB8EE` by night (hue 297, 11.27:1). The pair closest to its minimum still clears it by 22% (night) and 38% (day). The fonts come from `npm pack @expo-google-fonts/space-grotesk@0.4.1` and `@expo-google-fonts/space-mono@0.4.2` (licensed `MIT AND OFL-1.1`); `fonts/OFL.txt` is the two packages' `LICENSE_FONT` files, word for word, with a separator line between them. Both tarballs' sha512 equals the `dist.integrity` that `npm view` reports for those versions, and each `.ttf` has the same sha256 as the file in its tarball (prefixes: SpaceGrotesk 400 `637578d47b0e70e0`, 600 `279a5d22b8ab377f`, 700 `8fb63865c6afd083`, SpaceMono 400 `508a2a382b46a55b`).

The whole app suite also ran on a Quillmoor build: `EXPO_PUBLIC_BRAND=quillmoor npx jest`, 254 passed, the same count as the default build. That includes `wordmark-test.tsx`, which checks both brands' wordmarks in any build (Quillmoor's is the first real brand with the plain style).

| Screen (#12, #13) | Quillmoor | Patchwell |
| --- | --- | --- |
| Sign-in: the brand's heading and its three seeded people | [pass](ui/c-quillmoor-sign-in.jpg): "Who’s signing in?", Rowan, Avery, Jules; signing in as Rowan posts to `/auth/token` and gets 201 | [pass](ui/b-patchwell-sign-in.jpg) (part B) |
| Customer list, next date first | [pass](ui/c-quillmoor-list-customer.jpg) | [pass](ui/b-patchwell-visits.jpg) (part B) |
| Pro list | [pass](ui/c-quillmoor-list-pro.jpg): Avery sees Rowan's visits, including the moved one | [pass](ui/c-patchwell-list-pro.jpg): Dana |
| Empty list | [pass](ui/c-quillmoor-empty-pro.jpg): Jules | [pass](ui/c-patchwell-empty-pro.jpg): Kai |
| Open proposal: reason, note, dates, deadline | [pass](ui/c-quillmoor-dates.jpg) | [pass](ui/b-patchwell-dates.jpg) (part B) |
| Pick a date | [pass](ui/c-quillmoor-picked.jpg) | [pass](ui/c-patchwell-picked.jpg) |
| "Ask for another pro" sheet, then "Keep …'s dates" (the screenshot shows it open; after the tap, the screen's "Move to …" button was found again) | [pass](ui/c-quillmoor-decline-sheet.jpg) | [pass](ui/c-patchwell-decline-sheet.jpg) |
| "Ask for a person" sheet, then "Not now" (the screenshot shows it open; after the tap, "Ask for another pro" was found again on the screen) | [pass](ui/c-quillmoor-ask-person.jpg): "Someone from the Quillmoor team …" | [pass](ui/b-patchwell-ask-person.jpg) (part B) |
| Move, then the confirmed moment (Was / Now) | [pass](ui/c-quillmoor-moved.jpg): `POST /proposals/…/accept` 200; the database then held "Reschedule Accepted" and "Visit Moved" with brand `quillmoor` for Rowan | [pass](ui/c-patchwell-moved.jpg) |
| "Nobody came", only "Ask for a person" | [pass](ui/c-quillmoor-nobody-came.jpg) | [pass](ui/c-patchwell-nobody-came.jpg) |
| Past the cutoff: "Change the date" off, with the API's reason | [pass](ui/c-quillmoor-past-cutoff.jpg) | [pass](ui/c-patchwell-past-cutoff.jpg) |
| Offline list (the browser's `offline` event, not a real cut) | [pass](ui/c-quillmoor-offline-list.jpg) | [pass](ui/c-patchwell-offline-list.jpg) |
| Error: the API answers 500 to everything (a stand-in server on port 8014, then the real API again) | [pass](ui/c-quillmoor-error.jpg): three `GET /visits/…` answered 500, then "We couldn’t load this visit. Nothing about it has changed." with "Try again" | [pass](ui/c-patchwell-error.jpg): the same, three 500s |

### Another brand's person

The app lists only its own brand's people, so it cannot ask for another brand's person. Against the same server, at 04:08:21Z:

| Request | Answer |
| --- | --- |
| `POST /auth/token` `{"email":"rowan@quillmoor.test","brand":"quillmoor"}` | 201, Rowan, brand `quillmoor` |
| `{"email":"morgan@patchwell.test","brand":"quillmoor"}` | 404 `not_found` |
| `{"email":"rowan@quillmoor.test","brand":"patchwell"}` | 404 `not_found` |
| `{"email":"nobody@quillmoor.test","brand":"quillmoor"}` | 404 `not_found`, the same answer as for another brand's person |

### A finding about the app, not about brands

The first error attempts showed "You’re offline. This visit shows up when you have signal." instead of the error ([screenshot](ui/c-quillmoor-paused-hidden.jpg)), once with the API stopped and once with it answering 500. The browser pane was hidden at the time. React Query pauses retries while the page is not focused, a paused query has `fetchStatus: 'paused'`, and `src/app/visits/[id].tsx` reads that as offline. Once the pane was shown, the retries ran and the error state appeared, in both brands. So on web, a visit that fails while the tab is in the background is shown as "offline" until the tab comes back. This is behavior from #12 and #13, the same in both brands, and is left for its own ticket.

### Not covered

- "This visit isn't available" (#12 criterion 4) was not walked: it needs a URL typed in the address bar, and loading a URL signs the person out, since the token lives in memory. The screen code is shared; `visit-screen-test.tsx` covers it.
- Reduced motion: unverified in the browser, so the Definition of done box stays unchecked. The browser pane's tools cannot emulate `prefers-reduced-motion`, and turning on the macOS setting is a system change left to the owner. `motion-test.tsx` covers `reducedFade`, `src/theme/motion.ts` has no brand value, and #14 changes no motion code.
- Loading blocks were not captured: the local API answers before a screenshot.
- Native builds (iOS, Android) and haptics: unverified, nothing ran on a phone or a simulator.

## After merging #15: the customer's move in Quillmoor

`feat/14-quillmoor` at `58f43ad` (#15 merged through parts A and B), 2026-12-18 between 13:45Z and 13:53:37Z. A Quillmoor web build against part A's API on port 8014, freshly seeded (`php artisan migrate:fresh --seed`), with `customer-move` on (its default).

| Step | Result |
| --- | --- |
| Rowan opens the visit with Avery's open proposal | "Change the date" is disabled, with "Answer Avery’s dates first" |
| Rowan opens the Thursday, December 24 visit and taps "Change the date" | [pass](ui/c-quillmoor-move-picker.jpg): "These are the days Avery has open". The list skips December 24 (the visit's own day) and December 27, the day the seeder fills |
| Rowan picks Monday, December 28 and taps "Move to Monday, December 28" | [pass](ui/c-quillmoor-move-done.jpg): "Done. Avery is coming Monday, December 28.", in Quillmoor's colors and fonts |
| The database afterwards | The newest event is `{"name":"Visit Moved","brand":"quillmoor","user_id":4}`; Avery's December 24 shows `booked` 0 and December 28 shows 1 |
| Morgan, signed in on Patchwell, sends `GET /visits/{Rowan's visit}`, `GET …/move-options` and `POST …/move` | 404, 404 and 404 `not_found` |

The API side of the move per brand is also in Pest: `SeedTest` runs the list of days to move to for each brand, and checks it holds only that brand's pro's days.
