# Tests seen failing for #14

Each test was run before the code it covers and failed for the reason shown (trimmed). Part A is the API.

## Part A: the API

Command: `vendor/bin/pest tests/Feature/Auth/TokenTest.php tests/Feature/SchemaTest.php tests/Feature/Visits/BrandPairingTest.php` (SQLite), before the migration, the request and the Action changed.

| Test | Failure |
| --- | --- |
| TokenTest: refuses a missing or malformed email or brand, "no brand" | Expected response status code [422] but received 201. |
| TokenTest: refuses a missing or malformed email or brand, "not a brand id" | Expected response status code [422] but received 201. |
| TokenTest: answers the same 404 for an email nobody has and for a person of another brand | Expected response status code [404] but received 422. |
| TokenTest: signs in the person of the brand asked for when two brands share an email | UNIQUE constraint failed: users.email |
| SchemaTest: allows one email once per brand | UNIQUE constraint failed: users.email |
| BrandPairingTest: copies the customer's brand onto a new visit | The attribute [brand] either does not exist or was not retrieved for model [App\Models\Visit]. |
| BrandPairingTest: refuses a visit whose pro is of another brand | Exception [Illuminate\Database\QueryException] not thrown. |
| BrandPairingTest: refuses to assign a pro of another brand to an existing visit | Exception [Illuminate\Database\QueryException] not thrown. |

BrandPairingTest "refuses to move a visit to another brand while its people stay" passed before the change, for the wrong reason: the `brand` column did not exist, so the update threw. After review it was run with the two composite foreign keys removed from the migration (checked: no `references` left in the file) and failed with `Exception [Illuminate\Database\QueryException] not thrown.`; the keys were put back from a copy and it passes.

Command: `vendor/bin/pest tests/Feature/SeedTest.php` with the seeder from `main` put back in place for the run (checked: it had no `quillmoor`), then restored from a copy.

| Test | Failure |
| --- | --- |
| SeedTest: seeds a customer and two pros for each brand | Failed asserting that two arrays are identical (no Rowan, Avery or Jules). |
| SeedTest: pairs every seeded visit, proposal and held day within one brand | Failed asserting that actual size 6 matches expected size 12. |
| SeedTest: lets each brand's people sign in only with their own brand, "Quillmoor customer" | Expected response status code [201] but received 404. |
| SeedTest: seeds one open proposal from Dana | The Reschedule Proposed brands were `['patchwell']`, not `['patchwell', 'quillmoor']`. |

On PostgreSQL the first run of BrandPairingTest failed with `current transaction is aborted`: the refused write ended the test's transaction. Each refused write now runs in its own savepoint.

Command: `npx jest src/__tests__/api-client-test.ts src/__tests__/sign-in-test.tsx` (the app), before the client sent `brand`.

| Test | Failure |
| --- | --- |
| api-client-test: signs in with an email and the build's brand | `toEqual`: expected `brand: "patchwell"` in the body, received only `email`. |
| sign-in-test: signs in as Dana | `toMatchObject`: expected `brand: "patchwell"` in the body, received only `email`. |

## Part A, after review

| Test or check | Failure before the fix |
| --- | --- |
| TokenTest: keeps a separate sign-in limit for the same email in another brand | Expected response status code [201] but received 429. |
| The migration on PostgreSQL, run on a database migrated to the step before it that already held a Quillmoor customer's visit, without the backfill | `Foreign key violation: insert or update on table "visits" violates foreign key constraint "visits_customer_id_brand_foreign"`. With the backfill the same run ends with the visit's brand `quillmoor`. Checked by hand on the local PostgreSQL 15, not by a Pest test |

## Part B: the brand configs

Patchwell's `brand.json` holds the values the code typed before, so the old code passes the new tests on a Patchwell build. To see them fail for the right reason, a temporary brand `zz-sample` was added (another name, wordmark `Samplemark` in the mono font with the plain style, another background and primary, another heading, team name and people). The new tests and the `brands/` and `src/brand/` folders were copied into a worktree at part A's commit `e3811e0`, whose components still typed the brand, and run there with `EXPO_PUBLIC_BRAND=zz-sample npx jest`: 14 failed, 224 passed. The same tests on part B's code with the same brand: 238 passed. `zz-sample` was then deleted and the generated file written again.

| Test | Failure on the old code |
| --- | --- |
| theme-test: the light theme takes every color role from the brand | `toEqual`: 2 roles differ (background and primary) |
| theme-test: the dark theme tints the glass with the brand's surface | Expected pattern `/^rgba\(26,29,43,/`, received `"rgba(30,33,48,0.66)"` |
| wordmark-test: the zz-sample wordmark shows the brand's text, in its font and letter spacing | Unable to find an element with text: Samplemark |
| wordmark-test: the zz-sample and patchwell wordmarks use their style | Unable to find an element with testID: wordmark |
| foundation-test: opens on the home route with the brand's wordmark | Unable to find an element with text: Samplemark |
| sign-in-test: shows the brand's heading and one button per sample person | Unable to find an element with text: Pick a sample person |
| sign-in-test: signs in with the person's email and the build's brand | Unable to find an element with role: button, name: Continue as Bo, pro |
| sign-in-test (2 more), offline-test, visit-screen-test, visit-list-test | No "Pick a sample person" heading or "Continue as Ari, customer" button |
| ask-person-test: asks first, and "Not now" sends nothing | Unable to find "Someone from the sample team will see this visit, …" |

Command: `npx jest src/__tests__/brand-schema-test.ts` on part B's code, with Patchwell's day `textMuted` set to `#8A8FA3` and its night `primary` to `#7FD18B` (checked in the file), then restored from a copy.

| Test | Failure |
| --- | --- |
| brand-schema-test: the patchwell brand, by light, puts textMuted on background at 4.5:1 or more | Expected: >= 4.5, Received: 2.8187 |
| brand-schema-test: the same for textMuted on surface and on disabled | below 4.5 |
| brand-schema-test: the patchwell brand, by dark, has a primary that is not green, yellow-green, yellow or orange | the night primary `#7FD18B` was refused |
| brand-schema-test: matches the schema, and loads every folder through the build's check | the loader listed the three pairs and the primary |

Before that change the same file stopped as a whole ("Test suite failed to run") because it loaded the brands through the throwing loader; see the agent log.

| Check | Failure |
| --- | --- |
| `node scripts/brands.mjs --check` before the first generation | `brands/index.generated.ts is out of date with the brand folders. Run npm run brands in apps/mobile.` exit 1 |
| `node scripts/brand-scan.mjs`, first run | `apps/mobile/src/__tests__/brand-schema-test.ts:153: patchwell's color "#2B2A66"` and two more, exit 1 |
| `npx expo config` with `EXPO_PUBLIC_BRAND=nope` | `EXPO_PUBLIC_BRAND is "nope", which is not a folder in brands/. Known brands: patchwell`, exit 1 |
| `npx expo config` with Patchwell's night `focus` removed and wordmark style `round` | `wordmark.style must be "patch" or "plain"` and `colors.dark.focus is missing` |
