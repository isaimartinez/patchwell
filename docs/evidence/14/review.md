# Review of #14, part A (the API)

Three reviewers ran from their agent files in `.claude/agents/`, read-only with Read, Grep and Glob: correctness, architecture and integration. They had the plan, the ticket and the diff of part A. Every finding was checked against the code before sorting it. Several were raised by more than one reviewer; each is listed once.

## Confirmed
### High
- None.
### Medium
- `apps/api/tests/Feature/Visits/BrandPairingTest.php:43` (architecture, correctness): "refuses to move a visit to another brand" had never failed for its real reason; before the change it passed because the column did not exist. Failure: if the composite keys were dropped or written wrong, nothing showed this test would notice. Fixed: run with both keys removed from the migration, it failed (`QueryException not thrown`); the keys were restored from a copy. Recorded in `tests-seen-failing.md`. No code change.
### Low
- `apps/api/database/migrations/2026_12_18_000011_scope_users_and_visits_by_brand.php:20` (all three): `visits.brand` took the default `patchwell` and was not copied from each visit's customer before the keys were added. Failure: on a database that already held a visit of a non-Patchwell customer, the migration failed on PostgreSQL. Seen on the local PostgreSQL 15 with a Quillmoor visit inserted before the step. Fixed in 06591b1: an update copies the customer's brand first; the same run then ends with the visit on `quillmoor`.
- `apps/api/app/Providers/AppServiceProvider.php:42` (all three): the login limit was keyed by email and address, not by brand. Failure: five sign-ins as `morgan@example.test` on a Patchwell build made the same email on a Quillmoor build answer 429, though it is another person. Fixed in 06591b1, with a test seen failing (429 instead of 201).
- `apps/mobile/src/api/client.ts:12` (architecture): `??` kept an empty `EXPO_PUBLIC_BRAND`. Failure: `EXPO_PUBLIC_BRAND=` sent `brand: ""`, so every sign-in was 422. Fixed in 74ba10d with `||`. The typed default itself is a stopgap that part B replaces with the brand folder marked `"default": true`.
- `CLAUDE.md:27` (architecture): the new line named `apps/mobile/brands/` and said code holds no brand, neither of which is true until parts B and C. Failure: agents reading `main` after part A would look for a folder that does not exist. Fixed in 74ba10d: the line says what is true today; part B adds the rest.
- `apps/mobile/src/demo-people.ts:4`, `apps/mobile/README.md:14` (integration): "signing in sends only the email" was no longer true, and `EXPO_PUBLIC_BRAND` was not documented. Failure: someone building for another brand gets a 404 on every button with nothing pointing at the setting. Fixed in 74ba10d.

## Dismissed
- `apps/api/database/migrations/2026_12_18_000011_scope_users_and_visits_by_brand.php:38` (correctness, integration): `down()` cannot put back the global unique email once one email exists in two brands. Reason: that rollback cannot be lossless, and failing is the right answer, because those people cannot be told apart by email alone. A comment in `down()` now says so. The demo seed has no shared emails, so a rollback of the seed works.
- `apps/api/app/Models/Visit.php:37` (architecture): "a visit takes its customer's brand" sits in a model hook, not an Action, and the seeder repeats it. Reason: it is a default for a column the database guards, not a decision; no Action creates visits today, and a writer that skips the hook gets a refused insert, never a wrong pairing. The rule a later Action needs is the database's.
- `apps/api/app/Http/Requests/IssueTokenRequest.php:24` (architecture): the sign-in contract changed with no feature flag. Reason: the demo has no installed builds, and this PR changes the API and the app together, so `main` keeps working (seen in `ui.md`). The ticket and the approved design make `brand` part of sign-in.
- Whole diff (architecture): about 416 changed lines without the generated design page. Reason: about 120 of them are the plan and the evidence; code and tests are about 300. The PR states it.
- Evidence files untracked at review time (correctness). Reason: they are committed with this review, before the push.

## Fixes applied
- 06591b1 fix(api): login limit per brand, backfill visit brands before the keys
- 74ba10d fix: an empty EXPO_PUBLIC_BRAND falls back, and docs say what is true today
