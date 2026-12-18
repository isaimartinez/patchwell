# UI evidence for #14

## Part A: the app sends its brand at sign-in

Branch `feat/14-brand-api` at `3f4aee8`, run between 2026-12-18T03:25:49Z (the API check) and 03:26:47Z (the next logged time). The app on web (`npx expo start --web --port 8094`, `EXPO_PUBLIC_API_URL=http://localhost:8014/api/v1`, no `EXPO_PUBLIC_BRAND`) against part A's API on a fresh seed, in the desktop app's browser.

| Check | Result |
| --- | --- |
| "Continue as Morgan, customer" signs in against an API that now requires `brand` | pass: `POST /auth/token` answered 201 and the app opened "Your visits" with Morgan's six visits ([screenshot](ui/a-patchwell-visits.jpg)). Without `brand` the same call is 422 (`api.md`, 4.6), so the body carried it |
| The request body itself | Jest only (`api-client-test.ts`, `sign-in-test.tsx`): `{ email, brand: "patchwell" }`. The browser's network list showed the call and its status, not the body |

Part A changes no screen, so loading, empty, error and offline states and motion are unchanged and were not walked again here. Parts B and C walk every screen in both brands.
