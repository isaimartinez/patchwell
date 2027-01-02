# Review of #104

One reviewer: correctness, in its own subagent. The change is API only and adds nothing to the contract, so the architecture and integration reviewers were not run. Every finding was checked with a test on PostgreSQL and SQLite.

## Confirmed
### High
- `apps/api/config/sanctum.php:40` (correctness): Sanctum asks the `web` guard first, and that guard sends the id in a "remember me" cookie to the database as it came. Failure: any route with a token, with the cookie `remember_web_<hash>=abc|x|y` and no token → 500 on PostgreSQL. Fixed in this branch: no cookie guard.
### Medium
- `apps/api/app/Http/Requests/ProposeDatesRequest.php:33` (correctness): the new rule checks the values of the list, not its keys, and the key becomes part of the error. Failure: `option_ids[%FF]=x` → 500 on both databases. Fixed in this branch, in `Problem`, so it covers every error.
### Low
- `apps/api/app/Providers/AppServiceProvider.php:58` (correctness): the limit on sign-ins reads `email` and `brand` as text before they are validated. Failure: `{"email":["x"]}` → 500 on both databases. Fixed in this branch.
- `apps/api/app/Http/Middleware/Idempotency.php:44` (correctness): every body that is not UTF-8 had the same fingerprint. Failure: the same key with another day and an ignored `note` of `%FF` → the first answer again, not 422 `idempotency_key_reused`. Fixed in this branch.

## Dismissed
- None.

## Fixes applied
- `fix(api): read no sign-in cookie, and survive bytes that are not UTF-8 (#104)`
