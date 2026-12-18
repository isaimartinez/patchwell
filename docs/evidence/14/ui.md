# UI evidence for #14

## Part A: the app sends its brand at sign-in

Branch `feat/14-brand-api` at `3f4aee8`, run between 2026-12-18T03:25:49Z (the API check) and 03:26:47Z (the next logged time). The app on web (`npx expo start --web --port 8094`, `EXPO_PUBLIC_API_URL=http://localhost:8014/api/v1`, no `EXPO_PUBLIC_BRAND`) against part A's API on a fresh seed, in the desktop app's browser.

| Check | Result |
| --- | --- |
| "Continue as Morgan, customer" signs in against an API that now requires `brand` | pass: `POST /auth/token` answered 201 and the app opened "Your visits" with Morgan's six visits ([screenshot](ui/a-patchwell-visits.jpg)). Without `brand` the same call is 422 (`api.md`, 4.6), so the body carried it |
| The request body itself | Jest only (`api-client-test.ts`, `sign-in-test.tsx`): `{ email, brand: "patchwell" }`. The browser's network list showed the call and its status, not the body |

Part A changes no screen, so loading, empty, error and offline states and motion are unchanged and were not walked again here. Parts B and C walk every screen in both brands.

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

Loading, empty, error and offline states and motion are unchanged in this part; part C walks every screen of #12 and #13 in both brands and checks reduced motion.
