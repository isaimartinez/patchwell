# Plan for #14: One config per brand

Status: waiting for approval

## Summary
Each user already has a `brand`; the API starts using it. Sign-in takes `brand` and finds the user only inside that brand (anyone else is the same 404 as an unknown email), sign-in emails become unique per brand, and the database refuses a visit whose pro and customer have different brands. In the app, every brand becomes a folder `apps/mobile/brands/<id>/` with `brand.json`, its font files and their license. A script validates the folders and writes `brands/index.generated.ts`, `src/theme` fills its existing token names from the brand that `EXPO_PUBLIC_BRAND` picks, and a fictional second brand, **Quillmoor**, proves the switch with no change to hand-written code.

## Unknowns
- **No Action assigns a pro today.** Accept, decline and propose keep or remove the visit's pro, and there are no demo commands (`routes/console.php` only prunes). Assumption: the pairing rule is enforced by the database for every writer, present and future: `visits.brand` plus composite foreign keys `(customer_id, brand)` and `(pro_id, brand)` to a unique `users (id, brand)`. A `NULL` pro is allowed, as today. The test assigns a pro of another brand and sees it refused. If #15 adds a demo command that picks a pro, it picks from the visit's brand.
- **What the scan matches.** Assumption: each brand's `name` and wordmark text as whole words with case kept, every hex color in its `brand.json` (any case), and its font family and file names. The lowercase platform id in `config('patchwell.*')` and in the problem `type` URN (`urn:patchwell:problem:...`) is the repository's name, not the brand's, and stays. Brand ids in tests (`'patchwell'`) also stay: an id is data, not a typed name.
- **An unknown email answers 404, not 422.** The ticket wants a user of another brand to look the same as one who does not exist, so both become `404 not_found`. A missing or malformed `email` or `brand` stays `422 validation_failed`. Design section 7 changes with it.
- **The API keeps no brand list.** `brand` is validated as a short slug; a brand with no users simply finds nobody (404). The brands' configs live only in the app.
- **Brand strings today.** Only two screens name the company: the sign-in heading and "Ask for a person" (its sheet will say who sees the visit, for example "the Patchwell team"). The notice sender and the assistant's company name have no screen yet; #16 to #18 add them to the same schema, as the ticket says.
- **Demo people per brand.** The sign-in screen lists the seeded people of its brand. Assumption: they move from `src/demo-people.ts` into `brand.json` (`demoPeople`), since they are per-brand demo data and adding a brand must not touch code.
- **The default brand.** With no `EXPO_PUBLIC_BRAND`, the build uses the brand whose `brand.json` says `"default": true`; the schema requires exactly one. An unknown value stops the build with the list of known ids.
- **The hue rule applies to every brand**, day and night, not only the second one. Patchwell's indigo (hue 241) passes.
- **Fonts for Quillmoor (needs your OK).** Space Grotesk (400, 600, 700) and Space Mono (400), both SIL OFL 1.1. The plan gets the files with `npm pack @expo-google-fonts/space-grotesk @expo-google-fonts/space-mono` from the npm registry into the scratchpad and copies the four `.ttf` files and the license into `brands/quillmoor/fonts/`. Patchwell's Geist files are copied the same way from the installed `@expo-google-fonts/geist*` packages, which can then leave `package.json`. If you prefer the font packages as dependencies instead, say so.

## Risks
- **Size.** This is well over 400 lines. It ships as three PRs, with the plan approved once: **A** API (brand on sign-in, unique per brand, pairing, Quillmoor's seeded people, design and `CLAUDE.md`); **B** app configs (folders, schema, generator, Patchwell config, theme fed by the brand, scan in the gate); **C** the second brand (Quillmoor's folder and fonts, per-brand tests, both brands' screens as evidence). A and B carry "Part of #14"; only C closes it.
- **SQLite and the new foreign keys.** Adding composite foreign keys to `visits` needs a table rebuild on SQLite. If Laravel's SQLite grammar cannot add them in place, the migration rebuilds the table explicitly; PostgreSQL in CI runs it too. Every factory and the seeder set `visits.brand` from the customer, so existing tests keep passing.
- **Static styles.** Many components use `StyleSheet.create` with the static `colors` and `type`. The brand is fixed per build, so `tokens.ts` reads the active brand at import and keeps every token name; no component changes for colors. Shadows tinted with ink (`elevations`, `veils`) are computed from the brand's palette instead of typed rgba.
- **Both brands' fonts are bundled** in every build, because the generated file has static `require()` calls. Accepted for the demo; stated in the PR.
- **The parallel #15 session** also touches the design, the agent log, seeds and shared app files. When `main` moves, `main` is merged in (never rebased) and both sides kept.
- **A brand that looks real.** "Quillmoor" returned no company or product in a web search on 2026-12-18 (unverified beyond that). Its primary is plum, `#5A1F5E` by day (hue 296) and `#EBB8EE` by night, not on identity.md's Avoid list. Its wordmark is the plain style, no logo mark.

## Steps
1. **API: brand on sign-in.** `IssueTokenRequest` requires `email` and `brand` (slug); `IssueToken` finds the user by `brand` and `email` or throws a 404; the route and controller stay thin. Migration: drop the global unique on `users.email`, add unique `(brand, email)` and unique `(id, brand)`. Files: `apps/api/app/Http/Requests/IssueTokenRequest.php`, `apps/api/app/Actions/IssueToken.php`, `apps/api/database/migrations/2026_12_18_1000xx_brand_scoped_users.php`. Tests first: `apps/api/tests/Feature/Auth/TokenTest.php`, `apps/api/tests/Feature/SchemaTest.php`. Criteria: 4, 5.
2. **API: same brand on every visit.** Migration adds `visits.brand` (default `patchwell`) with composite foreign keys to `users (id, brand)` for customer and pro; `Visit` fills `brand` from its customer; `VisitFactory` and `ProposalScene` follow. Tests first: `apps/api/tests/Feature/Visits/BrandPairingTest.php` (a pro of another brand cannot be assigned, by create or update, on SQLite and PostgreSQL). Criteria: 5.
3. **API: seed both brands and check events.** `DemoSeeder` seeds Patchwell's people as today and Quillmoor's own customer and two pros with the same rows of section 4, each brand's visits using only its own pros. Tests first: `apps/api/tests/Feature/SeedTest.php` (every visit's pro shares its customer's brand; each brand signs in), and an analytics test where a Quillmoor customer accepts dates and the event's `brand` is `quillmoor`. Criteria: 4, 5.
4. **Docs for PR A.** Design section 6 (`visits.brand`, the constraints table, sign-in names unique per brand), section 7 (`POST /auth/token` body `{ "email", "brand" }`, 404 for unknown or another brand), section 12 (the acting user's brand). `CLAUDE.md`: the product uses fictional brands only, Patchwell and any brand under `apps/mobile/brands/`; no real company's name, logo, colors, copy or screenshots. Criteria: 4, 5.
5. **Mobile: brand schema, folders and generator.** `apps/mobile/brands/schema.js` (one CommonJS module used by the script, the app config and the tests): required keys, every color role in both themes as `#RRGGBB`, wordmark `{ text, font, letterSpacing, style: "patch" | "plain" }`, font families for `display`, `regular`, `semibold`, `bold`, `mono` with their files, strings `signInHeading` and `personTeam`, `demoPeople`, `default`; the contrast pairs of identity.md with their "Needs"; and the hue rule. `apps/mobile/scripts/brands.mjs` validates every folder and writes `apps/mobile/brands/index.generated.ts`; `--check` fails if the file is stale. `app.json` becomes `app.config.ts`, which validates the chosen brand and sets the app name, scheme and splash color from it, so a bad config stops `expo start` and `expo export` with a clear message. Tests first: `apps/mobile/src/__tests__/brand-schema-test.ts`. Criteria: 2, 6, 7.
6. **Mobile: Patchwell as a config.** `apps/mobile/brands/patchwell/brand.json` with today's values, `fonts/` with the Geist files and `OFL.txt`. `src/brand/index.ts` picks the brand from `EXPO_PUBLIC_BRAND` through the generated file. `src/theme/tokens.ts` keeps every token name and fills `palettes`, `fonts`, `elevations` and `veils` from the brand; `_layout.tsx` loads the brand's fonts; `Wordmark` and `TopBar` read text, font, letter spacing and style; the sign-in screen reads the heading and demo people; the "Ask for a person" sheet reads `personTeam`; the API client sends `brand`. Existing tests read names from the brand instead of typing them. Tests first: `apps/mobile/src/__tests__/wordmark-test.tsx`, `sign-in-test.tsx`, `api-client-test.ts`, `theme-test.ts`. Criteria: 2, 4.
7. **Gate: the brand scan and the stale check.** Two steps in `scripts/gate.mjs`: `mobile brands` (the generator's `--check`) and `repo brand scan` (`scripts/brand-scan.mjs` scans `apps/mobile/src` and `apps/api/app` for every brand's name, wordmark text, hex colors and font names, and lists each hit with its file). CI runs the gate's steps already. Seen failing once on purpose for each. Criteria: 1, 2.
8. **Mobile: the second brand.** `apps/mobile/brands/quillmoor/` with `brand.json` (plum palette, both themes, plain wordmark in Space Grotesk, its own sign-in heading and team name, its seeded people), `fonts/` and `OFL.txt`, then the generator. No hand-written file changes in this step; the PR shows that with `git diff --stat`. Per-brand tests: the Wordmark test, the contrast test and the hue test run with `describe.each` over every brand folder. Criteria: 3, 6, 7.
9. **Evidence.** `docs/evidence/14/api.md`: curl against a seeded server for sign-in per brand, the 404 for a Quillmoor user on a Patchwell sign-in and for an unknown email, unique per brand, and an event's brand. `docs/evidence/14/ui.md`: the app on web built once per brand (`EXPO_PUBLIC_BRAND=patchwell` and `=quillmoor`), every screen from #12 and #13 (sign-in, visit list, visit with dates to answer, the decline sheet, the moved visit, the "Ask for a person" sheet, offline and error states) in both brands, plus a bad `brand.json` stopping the build and the scan catching a planted color. Reduced motion checked once. Criteria: 1 to 7.

## Files to touch
- `apps/api/app/Http/Requests/IssueTokenRequest.php`: require `brand`, drop `exists`.
- `apps/api/app/Actions/IssueToken.php`: look up by brand and email, 404 otherwise.
- `apps/api/app/Models/Visit.php`: `brand` filled from the customer.
- `apps/api/database/migrations/` (new): users unique per brand, `visits.brand` and the composite foreign keys.
- `apps/api/database/factories/VisitFactory.php`, `apps/api/tests/Support/ProposalScene.php`: set `visits.brand`.
- `apps/api/database/seeders/DemoSeeder.php`: Quillmoor's people and visits.
- `apps/mobile/brands/schema.js`, `apps/mobile/brands/index.generated.ts` (new), `apps/mobile/brands/patchwell/**`, `apps/mobile/brands/quillmoor/**` (new): the configs.
- `apps/mobile/scripts/brands.mjs`, `scripts/brand-scan.mjs` (new), `scripts/gate.mjs`: generator, scan, gate steps.
- `apps/mobile/app.config.ts` (new, replaces `app.json`): name, scheme and splash from the brand.
- `apps/mobile/src/brand/index.ts` (new), `apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/app/index.tsx`, `apps/mobile/src/components/wordmark.tsx`, `apps/mobile/src/components/top-bar.tsx`, `apps/mobile/src/components/ask-person-sheet.tsx`, `apps/mobile/src/api/client.ts`; `apps/mobile/src/demo-people.ts` removed.
- `apps/mobile/package.json`: drop the Geist packages once their files are in the brand folder.
- `docs/system-design.md`, `CLAUDE.md`, `docs/agent-log.md`, `docs/STATUS.md`, `apps/mobile/README.md` (how to add a brand and run with one).

## Tests to write
- `apps/api/tests/Feature/Auth/TokenTest.php`: sign-in needs `brand`; the right brand gets a token; a Quillmoor user on a Patchwell sign-in and an unknown email get the same 404 body (criterion 4).
- `apps/api/tests/Feature/SchemaTest.php`: the same email in two brands is allowed, twice in one brand is refused (criterion 5).
- `apps/api/tests/Feature/Visits/BrandPairingTest.php`: creating or updating a visit with a pro of another brand fails; same brand passes; a visit with no pro passes (criterion 5).
- `apps/api/tests/Feature/SeedTest.php`: every seeded visit pairs within its brand; both brands' people can sign in (criteria 4, 5).
- `apps/api/tests/Feature/Proposals/AcceptProposalTest.php`: a Quillmoor customer's accept writes events with `brand` `quillmoor` (criterion 4).
- `apps/mobile/src/__tests__/brand-schema-test.ts`: every brand matches the schema; a config missing a color role, with a bad hex or a bad wordmark style fails with a message naming the field; every contrast pair meets its ratio in both themes; a palette with one pair below fails; a green, yellow-green, yellow or orange primary fails (criteria 2, 6, 7).
- `apps/mobile/src/__tests__/wordmark-test.tsx`: once per brand, the text, font, letter spacing and patch or plain style come from the brand (criteria 2, 3).
- `apps/mobile/src/__tests__/sign-in-test.tsx`, `api-client-test.ts`, `foundation-test.tsx`, `theme-test.ts`: heading, demo people and `brand` in the sign-in body come from the config; the theme's tokens equal the brand's values (criteria 2, 4).
- `scripts/brand-scan.mjs` and the generator's `--check`: seen failing on a planted hex color and on a stale generated file (criteria 1, 2).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 6, 7 | `scripts/brand-scan.mjs` in the gate, seen failing |
| 2 | 5, 6, 7 | `apps/mobile/src/__tests__/brand-schema-test.ts`, `apps/mobile/src/__tests__/wordmark-test.tsx`, `apps/mobile/src/__tests__/theme-test.ts` |
| 3 | 8, 9 | `apps/mobile/src/__tests__/wordmark-test.tsx` per brand, `docs/evidence/14/ui.md` |
| 4 | 1, 3, 4, 6 | `apps/api/tests/Feature/Auth/TokenTest.php`, `apps/api/tests/Feature/Proposals/AcceptProposalTest.php`, `apps/mobile/src/__tests__/api-client-test.ts` |
| 5 | 1, 2, 3 | `apps/api/tests/Feature/Visits/BrandPairingTest.php`, `apps/api/tests/Feature/SchemaTest.php`, `apps/api/tests/Feature/SeedTest.php` |
| 6 | 5, 8 | `apps/mobile/src/__tests__/brand-schema-test.ts` |
| 7 | 5, 8 | `apps/mobile/src/__tests__/brand-schema-test.ts` |

## Analytics events
- None new. Every existing event already takes `brand` from the acting user (`App\Analytics\Analytics`); a test proves it for a Quillmoor user.

## Out of scope
- Choosing a brand inside the app, a brand admin screen, brand-specific rules or features, and translations.
- Brand strings for #16 to #18 (notice sender, the assistant's company name): those tickets add them to the same schema.
- Splitting the bundle so each build carries only its own brand's fonts.
- Turning on the night theme; both palettes are still defined and checked.
