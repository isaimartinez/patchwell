# Ping the API from the start screen

This is a fixed fixture for the skill evals. It is not a real ticket: never build it.

**User story.** As a developer opening the app, I see on the start screen whether the API answers, so I know the app and the API are connected.

**Acceptance criteria**

1. Given the API is running, when anyone calls `GET /api/v1/ping`, then it answers 200 with `application/json` and `{"status": "ok", "version": "<config app.version>"}`. It needs no token.
2. Given any other method on `/api/v1/ping`, then the answer is 405 `application/problem+json` with the code `method_not_allowed`.
3. Given the start screen (`apps/mobile/src/app/index.tsx`), when it opens, then it shows still blocks while the call is pending, "API ok · v<version>" when it answers, and "API unreachable" with a "Try again" button when it fails.

**API contract.** `GET /api/v1/ping`, public.

**Analytics.** None.

**Out of scope.** Auth, caching, offline.
