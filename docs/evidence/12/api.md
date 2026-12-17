# API evidence for #12

Branch `feat/12-visits-api` at `3c3b0fd`, after the review fixes, run on 2026-12-17T23:25:45Z (Thursday, December 17 in `America/Mexico_City`, the seeded property's zone). `php artisan migrate:fresh --seed`, then `php artisan serve --port=8000` with the database cache store, so rate limits count across requests. A script made these calls and printed each one; tokens are cut to their first six characters. A first run, before the review, showed the list in the wrong order; `review-api.md` has that finding.

| Criterion | Result | Calls |
| --- | --- | --- |
| 1. One button per sample person; sign-in opens their list | pass for the API part (sign-in, sign-out). The buttons are in the app PR | 1.1 to 1.4 |
| 2. Own visits, next date first, 20 per page with a cursor; a pro sees their visits | pass: upcoming visits first (Dec 18, Dec 23), then past ones. 20 per page and the cursor are covered by `ListVisitsTest`, since the seed has 5 visits; a cursor the API did not make is 422 | 2.1 to 2.3, 9.6 |
| 3. The visit with server labels, the other person, `last_move`, actions | pass | 3.1, 3.2 |
| 4. Another's visit is 404 like a missing one; wrong role is 403 | pass | 4.1 to 4.3 |
| 5. Row 12: "Nobody came" with only "Ask for a person"; pro read only. Row 13 read only | pass. The reason is the `date_passed` notice; no blocked action is listed, as on the approved screen | 5.1 to 5.5 |
| 6. Less than 48 h before 10:00: `change_date` blocked with `past_cutoff` and a label | pass | 6.1 |
| 7. Handoff recorded with a reason; idempotency replay, 400, 422 | pass | 7.1 to 7.6 |
| 8. Empty, loading, error and offline states | app PR (`ui.md`). The API side of "empty" is 2.3 | 2.3 |
| 9. 401 `unauthenticated`, 429 `rate_limited` with `Retry-After`, problem+json | pass. Sign-in is limited per person: Dana signs in right after Kai hits the limit | 9.1 to 9.6 |
| 10. Seeded customer, two pros, rows 1, 2, 12 and 13, dates from today, brand `patchwell` | pass | 10.1 and the list |

Pest, run on the same commit: `{"result":"passed","tests":96,"passed":96,"assertions":336}`. A 500 as problem+json is covered by `ErrorsTest` only. Nothing here ran on PostgreSQL: unverified.

## Calls

### 1.1 Morgan signs in
    curl -sS -i -X POST http://localhost:8000/api/v1/auth/token -H Content-Type: application/json -d {"email":"morgan@patchwell.test"}
    HTTP/1.1 201 Created
    Content-Type: application/json
    X-RateLimit-Remaining: 4
    {"data":{"token":"1|SRgX…","user":{"id":1,"name":"Morgan","role":"customer","brand":"patchwell"}}}

### 1.2 an unknown email
    curl -sS -i -X POST http://localhost:8000/api/v1/auth/token -H Content-Type: application/json -d {"email":"nobody@patchwell.test"}
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    X-RateLimit-Remaining: 4
    {"type":"urn:patchwell:problem:validation_failed","title":"Some of the data is not valid.","status":422,"code":"validation_failed","errors":{"email":["The selected email is invalid."]}}

Morgan's list, summarized:
    {"id":"01ma356rpkk3f3dtq63bjnpj3n","date":"2026-12-18","status":"scheduled","notice":null,"allowed":["request_person"],"blocked":["past_cutoff"]}
    {"id":"01ma356rpkk3f3dtq63bjnpj3m","date":"2026-12-23","status":"scheduled","notice":null,"allowed":["request_person"],"blocked":[]}
    {"id":"01ma356rpmf3qqdmgtvfnygh0c","date":"2026-12-14","status":"scheduled","notice":"date_passed","allowed":["request_person"],"blocked":[]}
    {"id":"01ma356rpnmbxtp74549a3jvhw","date":"2026-12-11","status":"cancelled","notice":"cancelled","allowed":[],"blocked":[]}
    {"id":"01ma356rpnmbxtp74549a3jvhv","date":"2026-12-07","status":"completed","notice":"completed","allowed":[],"blocked":[]}
rows: 1=01ma356rpkk3f3dtq63bjnpj3m 2=01ma356rpkk3f3dtq63bjnpj3n 12=01ma356rpmf3qqdmgtvfnygh0c completed=01ma356rpnmbxtp74549a3jvhv cancelled=01ma356rpnmbxtp74549a3jvhw

### 2.1 Morgan's visits
    curl -sS -i http://localhost:8000/api/v1/visits -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 58
    {"data":[{"id":"01ma356rpkk3f3dtq63bjnpj3n","status":"scheduled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-18","label":"Friday, December 18"},"window":{"start":"2026-12-18","end":"2026-12-18","label":"Dec 18"},"pro":{"name":"Dana"},"notice":null,"last_move":null,"proposal":null,"allowed_actions":["request_person"],"blocked_actions":[{"action":"change_date","code":"past_cutoff","label":"Changes closed on Wednesday, December 16 at 10:00 am, two days before the visit. A person can still help."}]},{"id":"01ma356rpkk3f3dtq63bjnpj3m","status":"scheduled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-23","label":"Wednesday, December 23"},"window":{"start":"2026-12-23 …(trimmed)

### 2.2 Dana's visits (she is the current pro)
    curl -sS -i http://localhost:8000/api/v1/visits -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 59
    {"data":[{"id":"01ma356rpkk3f3dtq63bjnpj3n","status":"scheduled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-18","label":"Friday, December 18"},"window":{"start":"2026-12-18","end":"2026-12-18","label":"Dec 18"},"customer":{"name":"Morgan"},"notice":null,"last_move":null,"proposal":null,"allowed_actions":[],"blocked_actions":[]},{"id":"01ma356rpkk3f3dtq63bjnpj3m","status":"scheduled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-23","label":"Wednesday, December 23"},"window":{"start":"2026-12-23","end":"2026-12-24","label":"Dec 23 to 24"},"customer":{"name":"Morgan"},"notice":null,"last_move":null,"proposal":null,"allowed_actions":[],"blocked_actions":[]},{"id": …(trimmed)

### 2.3 Kai's visits (none)
    curl -sS -i http://localhost:8000/api/v1/visits -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 59
    {"data":[],"meta":{"next_cursor":null}}

### 3.1 Morgan opens a row 1 visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 57
    {"data":{"id":"01ma356rpkk3f3dtq63bjnpj3m","status":"scheduled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-23","label":"Wednesday, December 23"},"window":{"start":"2026-12-23","end":"2026-12-24","label":"Dec 23 to 24"},"pro":{"name":"Dana"},"notice":null,"last_move":null,"proposal":null,"allowed_actions":["request_person"],"blocked_actions":[]}}

### 3.2 Dana opens the same visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 58
    {"data":{"id":"01ma356rpkk3f3dtq63bjnpj3m","status":"scheduled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-23","label":"Wednesday, December 23"},"window":{"start":"2026-12-23","end":"2026-12-24","label":"Dec 23 to 24"},"customer":{"name":"Morgan"},"notice":null,"last_move":null,"proposal":null,"allowed_actions":[],"blocked_actions":[]}}

### 4.1 Kai opens Morgan's visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m -H Authorization: Bearer <token>
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    X-RateLimit-Remaining: 58
    {"type":"urn:patchwell:problem:not_found","title":"Not found.","status":404,"code":"not_found"}

### 4.2 a visit that does not exist
    curl -sS -i http://localhost:8000/api/v1/visits/01KCQ00000000000000000000Z -H Authorization: Bearer <token>
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    X-RateLimit-Remaining: 57
    {"type":"urn:patchwell:problem:not_found","title":"Not found.","status":404,"code":"not_found"}

### 4.3 Dana (a pro) asks for a person
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m/handoff -H Authorization: Bearer <token> -H Content-Type: application/json -H Idempotency-Key: C3A61486-14CF-45C5-9BF2-42F97ABAABBD -d {"reason":"asked_for_person"}
    HTTP/1.1 403 Forbidden
    Content-Type: application/problem+json
    X-RateLimit-Remaining: 19
    {"type":"urn:patchwell:problem:wrong_role","title":"This is not available to you.","status":403,"code":"wrong_role"}

### 5.1 Morgan opens the row 12 visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma356rpmf3qqdmgtvfnygh0c -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 56
    {"data":{"id":"01ma356rpmf3qqdmgtvfnygh0c","status":"scheduled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-14","label":"Monday, December 14"},"window":{"start":"2026-12-14","end":"2026-12-14","label":"Dec 14"},"pro":{"name":"Dana"},"notice":{"code":"date_passed","label":"Nobody came on Monday, December 14"},"last_move":null,"proposal":null,"allowed_actions":["request_person"],"blocked_actions":[]}}

### 5.2 Dana opens the row 12 visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma356rpmf3qqdmgtvfnygh0c -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 57
    {"data":{"id":"01ma356rpmf3qqdmgtvfnygh0c","status":"scheduled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-14","label":"Monday, December 14"},"window":{"start":"2026-12-14","end":"2026-12-14","label":"Dec 14"},"customer":{"name":"Morgan"},"notice":{"code":"date_passed","label":"Monday, December 14 passed and the visit was not marked as done"},"last_move":null,"proposal":null,"allowed_actions":[],"blocked_actions":[]}}

### 5.3 Morgan opens the completed visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma356rpnmbxtp74549a3jvhv -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 55
    {"data":{"id":"01ma356rpnmbxtp74549a3jvhv","status":"completed","service":"Lawn mowing","scheduled_date":{"date":"2026-12-07","label":"Monday, December 7"},"window":{"start":"2026-12-07","end":"2026-12-07","label":"Dec 7"},"pro":{"name":"Dana"},"notice":{"code":"completed","label":"Completed on Monday, December 7"},"last_move":null,"proposal":null,"allowed_actions":[],"blocked_actions":[]}}

### 5.4 Dana opens the cancelled visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma356rpnmbxtp74549a3jvhw -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 56
    {"data":{"id":"01ma356rpnmbxtp74549a3jvhw","status":"cancelled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-11","label":"Friday, December 11"},"window":{"start":"2026-12-11","end":"2026-12-11","label":"Dec 11"},"customer":{"name":"Morgan"},"notice":{"code":"cancelled","label":"This visit was cancelled"},"last_move":null,"proposal":null,"allowed_actions":[],"blocked_actions":[]}}

### 5.5 Morgan asks for a person on the completed visit
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma356rpnmbxtp74549a3jvhv/handoff -H Authorization: Bearer <token> -H Content-Type: application/json -H Idempotency-Key: 0DA73035-509E-4CAE-9237-DB782500D8B2 -d {"reason":"asked_for_person"}
    HTTP/1.1 409 Conflict
    Content-Type: application/problem+json
    X-RateLimit-Remaining: 19
    {"type":"urn:patchwell:problem:visit_not_movable","title":"This visit can no longer be changed.","status":409,"code":"visit_not_movable","visit":{"id":"01ma356rpnmbxtp74549a3jvhv","status":"completed","service":"Lawn mowing","scheduled_date":{"date":"2026-12-07","label":"Monday, December 7"},"window":{"start":"2026-12-07","end":"2026-12-07","label":"Dec 7"},"pro":{"name":"Dana"},"notice":{"code":"completed","label":"Completed on Monday, December 7"},"last_move":null,"proposal":null,"allowed_actions":[],"blocked_actions":[]}}

### 6.1 Morgan opens the row 2 visit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3n -H Authorization: Bearer <token>
    HTTP/1.1 200 OK
    Content-Type: application/json
    X-RateLimit-Remaining: 54
    {"data":{"id":"01ma356rpkk3f3dtq63bjnpj3n","status":"scheduled","service":"Lawn mowing","scheduled_date":{"date":"2026-12-18","label":"Friday, December 18"},"window":{"start":"2026-12-18","end":"2026-12-18","label":"Dec 18"},"pro":{"name":"Dana"},"notice":null,"last_move":null,"proposal":null,"allowed_actions":["request_person"],"blocked_actions":[{"action":"change_date","code":"past_cutoff","label":"Changes closed on Wednesday, December 16 at 10:00 am, two days before the visit. A person can still help."}]}}

### 7.1 Morgan asks for a person
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m/handoff -H Authorization: Bearer <token> -H Content-Type: application/json -H Idempotency-Key: B7466D07-5C52-4BF1-ABA4-1FF14CB9747A -d {"reason":"asked_for_person"}
    HTTP/1.1 201 Created
    Content-Type: application/json
    X-RateLimit-Remaining: 18
    {"data":{"id":"01ma356ws7cdws6xjhvs5twgn6","visit_id":"01ma356rpkk3f3dtq63bjnpj3m","reason":"asked_for_person","created_at":"2026-12-17T23:25:45Z"}}

### 7.2 the same request again, same key
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m/handoff -H Authorization: Bearer <token> -H Content-Type: application/json -H Idempotency-Key: B7466D07-5C52-4BF1-ABA4-1FF14CB9747A -d {"reason":"asked_for_person"}
    HTTP/1.1 201 Created
    Content-Type: application/json
    Idempotent-Replayed: true
    X-RateLimit-Remaining: 17
    {"data":{"id":"01ma356ws7cdws6xjhvs5twgn6","visit_id":"01ma356rpkk3f3dtq63bjnpj3m","reason":"asked_for_person","created_at":"2026-12-17T23:25:45Z"}}

### 7.3 no key
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m/handoff -H Authorization: Bearer <token> -H Content-Type: application/json -d {"reason":"asked_for_person"}
    HTTP/1.1 400 Bad Request
    Content-Type: application/problem+json
    X-RateLimit-Remaining: 16
    {"type":"urn:patchwell:problem:idempotency_key_required","title":"The Idempotency-Key header is required.","status":400,"code":"idempotency_key_required"}

### 7.4 the same key with another body
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m/handoff -H Authorization: Bearer <token> -H Content-Type: application/json -H Idempotency-Key: B7466D07-5C52-4BF1-ABA4-1FF14CB9747A -d {"reason":"complaint"}
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    X-RateLimit-Remaining: 15
    {"type":"urn:patchwell:problem:idempotency_key_reused","title":"This Idempotency-Key was already used for a different request.","status":422,"code":"idempotency_key_reused"}

### 7.5 a reason outside the list
    curl -sS -i -X POST http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m/handoff -H Authorization: Bearer <token> -H Content-Type: application/json -H Idempotency-Key: 1423B67F-EB3C-4793-B82A-F73F2A0F6728 -d {"reason":"pizza"}
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    X-RateLimit-Remaining: 14
    {"type":"urn:patchwell:problem:validation_failed","title":"Some of the data is not valid.","status":422,"code":"validation_failed","errors":{"reason":["The selected reason is invalid."]}}

### 7.6 rows written (read with artisan tinker)
    {"handoffs":1,"person_requested":[{"name":"Person Requested","user_id":1,"brand":"patchwell","properties":{"visit_id":"01ma356rpkk3f3dtq63bjnpj3m","reason":"asked_for_person","via":"buttons"}}]}

### 9.1 no token
    curl -sS -i http://localhost:8000/api/v1/visits
    HTTP/1.1 401 Unauthorized
    Content-Type: application/problem+json
    {"type":"urn:patchwell:problem:unauthenticated","title":"Sign in to continue.","status":401,"code":"unauthenticated"}

### 9.2 a bad token
    curl -sS -i http://localhost:8000/api/v1/visits -H Authorization: Bearer 1|not-a-token
    HTTP/1.1 401 Unauthorized
    Content-Type: application/problem+json
    {"type":"urn:patchwell:problem:unauthenticated","title":"Sign in to continue.","status":401,"code":"unauthenticated"}

### 9.3 Morgan reads until the limit
    read number 55 answered 429

### 9.3 the answer at the limit
    curl -sS -i http://localhost:8000/api/v1/visits/01ma356rpkk3f3dtq63bjnpj3m -H Authorization: Bearer <token>
    HTTP/1.1 429 Too Many Requests
    Content-Type: application/problem+json
    Retry-After: 58
    {"type":"urn:patchwell:problem:rate_limited","title":"Too many requests. Try again in a minute.","status":429,"code":"rate_limited"}

### 9.4 sign-ins until the limit
    sign-in number 5 of this loop answered 429

### 9.5 Dana signs in right after Kai hit the limit
    curl -sS -i -X POST http://localhost:8000/api/v1/auth/token -H Content-Type: application/json -d {"email":"dana@patchwell.test"}
    HTTP/1.1 201 Created
    Content-Type: application/json
    X-RateLimit-Remaining: 3
    {"data":{"token":"9|3M0f…","user":{"id":2,"name":"Dana","role":"pro","brand":"patchwell"}}}

### 9.6 a cursor the API did not make
    curl -sS -i http://localhost:8000/api/v1/visits?cursor=not-a-cursor -H Authorization: Bearer <token>
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    X-RateLimit-Remaining: 55
    {"type":"urn:patchwell:problem:validation_failed","title":"Some of the data is not valid.","status":422,"code":"validation_failed","errors":{"cursor":["The cursor is not valid. Start again from the first page."]}}

### 1.3 Kai signs out
    curl -sS -i -X DELETE http://localhost:8000/api/v1/auth/token -H Authorization: Bearer <token>
    HTTP/1.1 204 No Content
    X-RateLimit-Remaining: 19

### 1.4 Kai's old token
    curl -sS -i http://localhost:8000/api/v1/visits -H Authorization: Bearer <token>
    HTTP/1.1 401 Unauthorized
    Content-Type: application/problem+json
    {"type":"urn:patchwell:problem:unauthenticated","title":"Sign in to continue.","status":401,"code":"unauthenticated"}

### 10.1 seeded people and visits (artisan tinker)
    {"today":"2026-12-17","users":[{"name":"Morgan","email":"morgan@patchwell.test","role":"customer","brand":"patchwell"},{"name":"Dana","email":"dana@patchwell.test","role":"pro","brand":"patchwell"},{"name":"Kai","email":"kai@patchwell.test","role":"pro","brand":"patchwell"}],"visits":[{"status":"completed","scheduled_date":"2026-12-07","window_start":"2026-12-07","window_end":"2026-12-07"},{"status":"cancelled","scheduled_date":"2026-12-11","window_start":"2026-12-11","window_end":"2026-12-11"},{"status":"scheduled","scheduled_date":"2026-12-14","window_start":"2026-12-14","window_end":"2026-12-14"},{"status":"scheduled","scheduled_date":"2026-12-18","window_start":"2026-12-18","window_e …(trimmed)
