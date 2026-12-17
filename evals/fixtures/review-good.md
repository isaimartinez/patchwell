# Review of fixture

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- `apps/api/app/Http/Controllers/PingController.php:12` (correctness): the version comes from `env()`. Failure: with cached config, `env()` returns null and the response says `"version": null`. Fixed in abc1234.
### Medium
- None.
### Low
- None.

## Dismissed
- `apps/mobile/src/app/index.tsx:30` (integration): the app reads `data.version` but the API sends `version`. Reason: the API Resource wraps it in `data`, as `PingTest` asserts.

## Fixes applied
- abc1234 fix(api): read the version with config()
