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

## Merging #15 into #14

#15's seed test "seeds one of Dana's days full" failed on the merged code: it found two visits on Morgan's row 1 date, one in each brand. It now runs once per brand, and checks that the list of days holds only that brand's pro's days.

| Break | Failure |
| --- | --- |
| The full day seeded only for Patchwell (`$brand === 'patchwell' &&` added in `DemoSeeder.php`, confirmed with grep) | the Quillmoor case: `0 is identical to 3` |
| `MoveOptions` also lists the days of the pro three ids later, the other brand's pro (confirmed with grep) | the Patchwell case: the list of dates doubles |

Both pass after the restore.

## The brand counts on PostgreSQL

CI run 50308860201 failed on `SeedTest` "pairs every seeded visit …" at 6c4713b: the expected `'patchwell' => 6` came after `'quillmoor' => 6`. The counts are now sorted by key. With the query ordered by brand descending (quillmoor's rows first, as CI saw, confirmed with grep), the old check fails with the same diff and the new one passes. Both pass on the restored file, and the PostgreSQL suite passes: 257 passed, 1 skipped.
