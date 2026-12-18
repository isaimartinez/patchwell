# API evidence for #16

Branch `feat/16-scheduling-assistant` at `3e1b4f8`, run on 2026-12-18T14:03:26Z. Seeded with `migrate:fresh --seed`, served with `php artisan serve --port=8000`, the assistant's switch on in a local `.env` (not committed).

No model key is set and the model's address points at a closed local port, so every call that reaches the model fails fast. That is how criterion 5 is shown for real. The success path of `POST .../assistant/messages` (a reply, a draft made by the model) is covered by the Pest suite with the fake model and is **unverified against a running server**: it needs the owner's key and OK. Drafts below are made with the tools' own classes (`list_move_options`, then `draft_move`) in `php artisan tinker` against the same database, then confirmed and discarded over HTTP.

| Criterion | Result | Calls |
| --- | --- | --- |
| 1. Tools read only this visit; an id not offered is `option_not_offered` | pass (HTTP: 404/403/401; tools: tinker and Pest) | Visit and conversation; A proposal is open |
| 2. The card's fields; confirm runs the same move and returns the visit | pass | Drafts |
| 3. `visit_changed`, `draft_closed`, "Not this", a newer draft replaces the old | pass (replace and late: Pest only) | Drafts; A draft after the visit changed |
| 4. With a proposal open, only its dates; confirming accepts it | pass | A proposal is open |
| 5. The model fails: 503 `assistant_unavailable`, nothing saved but the message | pass (fail path); refuse, timeout and saved-draft paths: Pest only | The model fails |
| 6. Switched off: no way to write, buttons stay, an older draft still confirms | pass | The switch turned off |
| 7. Proposal and confirm at once on PostgreSQL | pass in `tests/Race/DraftRaceTest.php` (see `tests-seen-failing.md`) | none over curl |
| 8. Evals on Claude Haiku 5.5 | **unverified**: fake model 60 of 60 only; the real run waits for the owner's key and OK | none |
| 9. Tests need no key; messages older than 30 days pruned | pass | Messages older than 30 days are pruned; Pest below |

Rate limits (section 11) are checked at the end.

## Visit and conversation
### Row 1: message_assistant is allowed for Morgan
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"allowed":["change_date","message_assistant","request_person"]}

### GET the empty conversation
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"messages":[],"draft":null,"handed_off":false}}

### Another user (Kai) gets 404
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 3|0zZw… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    {"status":404,"code":"not_found"}

### The visit's pro (Dana) gets 403 wrong_role
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 2|87yZ… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 403 Forbidden
    Content-Type: application/problem+json
    {"status":403,"code":"wrong_role"}

### No token gets 401
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 401 Unauthorized
    Content-Type: application/problem+json
    {"status":401,"code":"unauthenticated"}

### A message over 500 characters is 422
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -d {"body":"aaaa… (501 characters)"}
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    {"status":422,"code":"validation_failed","errors":{"body":["The body field must not be greater than 500 characters."]}}

## The model fails (no model reachable)
### POST with no model reachable: 503 assistant_unavailable, no Idempotency-Key needed
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -d {"body":"Can we do Saturday instead?"}
    HTTP/1.1 503 Service Unavailable
    Content-Type: application/problem+json
    {"status":503,"code":"assistant_unavailable","title":"The assistant can’t answer right now. Nothing has changed."}

### The customer's message stays; no reply was saved
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"messages":[{"role":"customer","body":"Can we do Saturday instead?"}],"draft":null,"handed_off":false}

## Drafts
### GET shows the pending draft with the server's line
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"id":"01ma4qd39shvz7xvq1s35jrk5d","status":"pending","from":{"date":"2026-12-24","label":"Thursday, December 24","parts":{"weekday":"Thu","day":"24","month":"December"}},"to":{"date":"2026-12-28","label":"Monday, December 28","parts":{"weekday":"Mon","day":"28","month":"December"}},"pro":{"name":"Dana","first_name":"Dana"},"line":"Nothing has changed yet.","confirm_label":"Move to Monday","expires_at":"2026-12-18T14:17:57Z"}

### Kai cannot confirm Morgan's draft: 404
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd39shvz7xvq1s35jrk5d/confirm -H Authorization: Bearer 3|0zZw… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000001
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    {"status":404,"code":"not_found"}

### Dana (the pro) cannot confirm: 403 wrong_role
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd39shvz7xvq1s35jrk5d/confirm -H Authorization: Bearer 2|87yZ… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000002
    HTTP/1.1 403 Forbidden
    Content-Type: application/problem+json
    {"status":403,"code":"wrong_role"}

### Confirm without a key: 400
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd39shvz7xvq1s35jrk5d/confirm -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 400 Bad Request
    Content-Type: application/problem+json
    {"status":400,"code":"idempotency_key_required"}

### Confirm: 200 with the moved visit
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd39shvz7xvq1s35jrk5d/confirm -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000003
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":{"date":"2026-12-28","label":"Monday, December 28"},"last_move":"customer"}

### Same key again: replayed
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd39shvz7xvq1s35jrk5d/confirm -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000003
    HTTP/1.1 200 OK
    Content-Type: application/json
    Idempotent-Replayed: true
    {"date":{"date":"2026-12-28","label":"Monday, December 28"}}

### Confirm again with a new key: 409 draft_closed with the visit
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd39shvz7xvq1s35jrk5d/confirm -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000004
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"status":409,"code":"draft_closed","visit_date":"2026-12-28"}

### Events written
    Change Draft Confirmed []
    Change Draft Created []
    Visit Moved {"from":"2026-12-24","to":"2026-12-28","via":"assistant"}

## A draft after the visit changed, and discard
### The customer moves the visit with the buttons after the draft
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/move -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000005 -d {"option_id":"pd_01ma4qd2qcxenmnj0z5hm9chcg"}
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":"2026-12-31"}

### Confirming the older draft: 409 visit_changed with the current visit
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd3xt63n04309r8syv6rc/confirm -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000006
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"status":409,"code":"visit_changed","visit_date":"2026-12-31"}

### Not this: discard answers 200 with the draft
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd3xt63n04309r8syv6rc/discard -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000007
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"status":"discarded"}

### Discard again: 409 draft_closed
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd3xt63n04309r8syv6rc/discard -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000008
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    {"status":409,"code":"draft_closed"}

## A proposal is open: only its dates, and confirming accepts it
### The visit with Dana's proposal
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q49z5hp37ancyqa6sb -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"allowed":["accept_proposal","decline_proposal","message_assistant","request_person"],"offered":["2026-12-25","2026-12-26"]}

### list_move_options with the proposal open, then draft_move with a pd_ day it did not offer (from tinker, the tools' own classes)
    [["po_01ma4qd2qtkm5m6qcsvr3t70yb","2026-12-25"],["po_01ma4qd2qtkm5m6qcsvr3t70yc","2026-12-26"]]
    {"error":"option_not_offered","next_step":"Call list_move_options and use one of those ids."}

### Confirm the draft for one of the proposal's dates
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd4ajjsjegwsxhybm2q82/confirm -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000009
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":"2026-12-26","proposal":"accepted"}

### Events for that visit
    Change Draft Confirmed via=-
    Reschedule Accepted via=assistant
    Visit Moved via=assistant

## The switch turned off
(PATCHWELL_SCHEDULING_ASSISTANT set to false in apps/api/.env; the server reads it on each request)

### Switched off: message_assistant is gone, change_date and request_person stay
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"allowed":["change_date","request_person"]}

### Switched off: the conversation and its draft can still be read
    curl -sS -i http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"draft":"pending","messages":1}

### Switched off: writing is refused with 503 and nothing is called
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -d {"body":"Is Friday open?"}
    HTTP/1.1 503 Service Unavailable
    Content-Type: application/problem+json
    {"status":503,"code":"assistant_unavailable"}

### Switched off: the draft made before still confirms
    curl -sS -i -X POST http://localhost:8000/api/v1/change-drafts/01ma4qd4ryyrbez9pxb95pn71v/confirm -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -H Idempotency-Key: 6f1d1c1e-0000-4000-8000-000000000010
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"date":"2026-12-19"}

## Messages older than 30 days are pruned
### php artisan model:prune (scheduled daily in routes/console.php)
    messages before: 2; prune: App\Models\AssistantMessage, 1 record; after (total, older than 30 days): 1 0

## Rate limit
### The 11th message in a minute: 429 rate_limited with Retry-After
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma4qd2q0e9fb6wj9q8chnxpv/assistant/messages -H Authorization: Bearer 1|bBFX… -H Content-Type: application/json -H Accept: application/json -d {"body":"hello again"}
    HTTP/1.1 429 Too Many Requests
    Content-Type: application/problem+json
    Retry-After: 57
    {"status":429,"code":"rate_limited"}

Pest (SQLite): `404 tests, 393 passed, 11 skipped (1896 assertions)`. PostgreSQL with the race tests: see `tests-seen-failing.md`, steps 9 to 11.
