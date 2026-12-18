# Review of #14, part B (the brand configs)

Three reviewers ran from their agent files in `.claude/agents/`, read-only with Read, Grep and Glob: correctness, architecture and integration. They had the plan, the ticket and the diff of part B against part A. Every finding was checked against the code before sorting it. Several were raised by more than one reviewer; each is listed once.

## Confirmed
### High
- None.
### Medium
- `apps/mobile/brands/schema.js:107` (correctness, architecture): the avoided hue band was 30 to 160, so orange at hue 17 to 29 (`#C2410C`, `#FB923C`) and emerald at 161 to 163 (`#047857`) passed as a primary. Failure: a brand with an orange night primary passed the whole schema and shipped the orange button identity.md avoids. Fixed in 8051840: the band is 15 to 165, with tests at both edges and just outside them, seen failing against the old band.
- `scripts/brand-scan.mjs:34` (correctness, architecture): the scan matched only `#RRGGBB` and names with case kept, in `src/` and the API's `app/`. Failure: `rgba(43,42,102,0.26)` (Patchwell's primary, the way the old `tokens.ts` typed it), `#2B2A6642`, `PATCHWELL`, or a name typed in `app.config.ts` passed the gate. Fixed in bceb9fe: it reads `rgb()`/`rgba()`, alpha and short hex, names in any case except the lowercase id, and also scans `app.config.ts` and `apps/mobile/scripts`. Seen failing on each planted form.
- `docs/evidence/14/tests-seen-failing.md:47` (architecture): most schema tests and three theme tests had never been seen failing for their own reason. Failure: a `validateBrand` that stopped reporting missing roles would have left them green. Fixed: every check was broken once and restored; the failing tests are recorded.
- `apps/mobile/brands/schema.js:1`, `schema.d.ts` (architecture): the schema is plain JavaScript with hand-written types, so the lists it checks and the types the app trusts could drift apart silently. Failure: a string key added to `BrandConfig` but not to `stringKeys` types as `string` and shows "undefined" on a brand without it. Fixed in 8051840 with a test that types every role, font, string and style key and compares them with the runtime lists; seen failing when `stringKeys` lost a key. The files stay JavaScript: Node loads them in `app.config.ts` and the generator.
### Low
- `apps/mobile/app.config.ts:8` and `apps/mobile/src/brand/index.ts:16` (all three): `app.config.ts` checked the folders but the bundle reads `index.generated.ts`. Failure: a new folder without `npm run brands` passed `expo start` and the app opened on a crash; changed font families fell back to the system font. Fixed in 8051840: the generated file carries a fingerprint of its inputs, and `app.config.ts` stops on a mismatch (seen failing). The app's message also says to run `npm run brands`.
- `apps/mobile/brands/schema.js:62` (all three): ids and font families could start with a digit or hold empty dash parts, ids had no length limit, and two folders could share an import name or app id. Failure: `9lawn` made the generator die with a Prettier syntax error; a 41-character id made every sign-in a 422; `lawn-co` and `lawnco` got the same bundle id. Fixed in 8051840, each with a test seen failing.
- `apps/mobile/brands/schema.js:188` (correctness): `"fontLicense": "fonts/"` passed, since a directory exists. Failure: a brand with no license file passed. Fixed in 8051840: it must be a file name, and the loader checks it is a file.
- `apps/mobile/src/components/top-bar.tsx:52` (correctness, architecture): the top bar's name moved from SemiBold to Bold while `ui.md` said "unchanged". Failure: every screen with the top bar looked heavier. Fixed in 8051840: back to `type.heading`; checked in the browser (`ui.md`).
- `apps/mobile/src/theme/tokens.ts:37` (correctness, architecture): the night glass fill changed from `rgb(30 33 48 / .66)` to the night surface at 66% with identity.md unchanged. Failure: the design doc and the theme test disagreed. Fixed in e9ddba7: identity.md gives the new value. Not visible: night is off.
- `apps/mobile/app.config.ts:24` (all three): the native splash moved from `#4A2A6A` to `#EEF0F6` without a note. Failure: a reader of the evidence would not know the launch screen changed. Documented in `ui.md`; intended, since the old value belonged to the palette before Glass. Native unverified.
- `apps/mobile/src/theme/tokens.ts:50` (correctness): `fonts.display` was required but no style read it. Failure: a brand whose display family differs saw no effect. Fixed in 8051840: `type.display` uses it.
- `scripts/brand-scan.mjs:24` (correctness, integration): a `brand.json` with no name crashed the scan with a stack trace. Failure: the gate failed with a TypeError instead of naming the broken file. Fixed in bceb9fe.
- `apps/mobile/src/theme/use-theme.ts:9`, `docs/design/identity.md:132`, `apps/mobile/README.md:27` (integration, architecture): docs still named `app.json` and the removed font packages, and "No hand-written code changes" contradicted the seeder step. Failure: someone turning night on would edit an `app.json` that no longer exists. Fixed in 8051840 and e9ddba7.

## Dismissed
- `apps/mobile/brands/schema.js:107` (correctness, architecture): "bright saturated blue" from identity.md's Avoid list is not checked. Reason: the ticket and the approved plan ask for green, yellow-green, yellow and orange only. A blue rule needs its own definition; it is a follow-up, not part of #14.
- Whole diff (architecture): about 1,000 changed lines of code and tests without generated files, fonts and the lockfile, over the 400-line guideline. Reason: the approved plan already splits #14 into three PRs, and this one is the schema with its tests, about half of it. The PR body says so, and the owner can ask for a further split.
- `apps/mobile/brands/patchwell/fonts/OFL.txt:1` (architecture): the license's copyright line names the upstream project's repository. Reason: SIL OFL 1.1 requires the notice to travel with the font, so it stays word for word; the README now says license files are kept as they are, and the scan does not read them.

## Fixes applied
- 8051840 fix(mobile): review of the brand configs
- bceb9fe fix: the brand scan reads rgb(), alpha and short hex, names in any case
- e9ddba7 docs: brand review fixes in identity.md, the README and the evidence
