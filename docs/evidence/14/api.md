# API evidence for #14, part A

Branch `feat/14-brand-api` at `3f4aee8`, run on 2026-12-18T03:25:49Z. Seeded with `php artisan migrate:fresh --seed` on SQLite, served by `php artisan serve --port=8014` (8000 was left free for the parallel #15 session). The calls come from [`verify-api-a.sh`](verify-api-a.sh); bodies are cut at 400 characters and tokens at six.

Part A is the API side of criteria 4 and 5. Criteria 1, 2, 3, 6 and 7 are about the app and are verified in parts B and C.

| Criterion | Result | Calls |
| --- | --- | --- |
| 4. A Patchwell build: a user of the second brand gets 404, the same as someone who does not exist. Every change's event carries the acting user's brand | pass | 4.1 to 4.9 |
| 5. A visit's customer and pro have the same brand; the seeder only picks pros of the visit's brand; a pro of another brand cannot be assigned; sign-in names are unique per brand | pass. There are no demo commands yet (`routes/console.php` only prunes), so the seeder is the only one that picks pros | 5.1 to 5.5 |

4.3 and 4.4 have byte-for-byte the same body. The database's own refusals in 5.2 and 5.4 come from `sqlite3` with foreign keys on, as Laravel runs SQLite; on PostgreSQL the same constraints are covered by Pest (below).

Pest on SQLite: `196 tests, 191 passed, 5 skipped` (the race tests, which need PostgreSQL). On the local PostgreSQL 15 with `PATCHWELL_REQUIRE_RACE_TESTS=1`: `196 tests, 195 passed, 1 skipped` (an SQLite-only test). Same commit.

## Calls

### 4. Sign-in is narrowed by brand
#### 4.1 A Patchwell build signs in Morgan
    curl -sS -i '-X' 'POST' 'http://localhost:8014/api/v1/auth/token' '-H' 'Accept: application/json' '-H' 'Content-Type: application/json' '-d' '{"email":"morgan@patchwell.test","brand":"patchwell"}'
    HTTP/1.1 201 Created
    Content-Type: application/json
    {"data":{"token":"1|74SMka…","user":{"id":1,"name":"Morgan","role":"customer","brand":"patchwell"}}}

#### 4.2 A Quillmoor build signs in Rowan
    curl -sS -i '-X' 'POST' 'http://localhost:8014/api/v1/auth/token' '-H' 'Accept: application/json' '-H' 'Content-Type: application/json' '-d' '{"email":"rowan@quillmoor.test","brand":"quillmoor"}'
    HTTP/1.1 201 Created
    Content-Type: application/json
    {"data":{"token":"2|C4vmx5…","user":{"id":4,"name":"Rowan","role":"customer","brand":"quillmoor"}}}

#### 4.3 A Patchwell build: Quillmoor's Avery gets 404
    curl -sS -i '-X' 'POST' 'http://localhost:8014/api/v1/auth/token' '-H' 'Accept: application/json' '-H' 'Content-Type: application/json' '-d' '{"email":"avery@quillmoor.test","brand":"patchwell"}'
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    {"type":"urn:patchwell:problem:not_found","title":"Not found.","status":404,"code":"not_found"}

#### 4.4 A Patchwell build: an email nobody has gets the same 404
    curl -sS -i '-X' 'POST' 'http://localhost:8014/api/v1/auth/token' '-H' 'Accept: application/json' '-H' 'Content-Type: application/json' '-d' '{"email":"nobody@patchwell.test","brand":"patchwell"}'
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    {"type":"urn:patchwell:problem:not_found","title":"Not found.","status":404,"code":"not_found"}

#### 4.5 A Quillmoor build: Patchwell's Dana gets 404
    curl -sS -i '-X' 'POST' 'http://localhost:8014/api/v1/auth/token' '-H' 'Accept: application/json' '-H' 'Content-Type: application/json' '-d' '{"email":"dana@patchwell.test","brand":"quillmoor"}'
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    {"type":"urn:patchwell:problem:not_found","title":"Not found.","status":404,"code":"not_found"}

#### 4.6 No brand is 422
    curl -sS -i '-X' 'POST' 'http://localhost:8014/api/v1/auth/token' '-H' 'Accept: application/json' '-H' 'Content-Type: application/json' '-d' '{"email":"morgan@patchwell.test"}'
    HTTP/1.1 422 Unprocessable Content
    Content-Type: application/problem+json
    {"type":"urn:patchwell:problem:validation_failed","title":"Some of the data is not valid.","status":422,"code":"validation_failed","errors":{"brand":["The brand field is required."]}}

#### 4.7 Rowan (Quillmoor) cannot read Morgan's visit
    curl -sS -i 'http://localhost:8014/api/v1/visits/01ma3jx2b179xmmfevpbvk2g7x' '-H' 'Accept: application/json' '-H' 'Authorization: Bearer <token>'
    HTTP/1.1 404 Not Found
    Content-Type: application/problem+json
    {"type":"urn:patchwell:problem:not_found","title":"Not found.","status":404,"code":"not_found"}

Rowan's visit waiting for an answer: pro Avery

#### 4.8 Rowan accepts Avery's first date
    curl -sS -i '-X' 'POST' 'http://localhost:8014/api/v1/proposals/01ma3jx334419bs0ydrvepsfxg/accept' '-H' 'Accept: application/json' '-H' 'Content-Type: application/json' '-H' 'Authorization: Bearer <token>' '-H' 'Idempotency-Key: 3F86A29C-C74A-410B-8C66-E5BDA1346D3A' '-d' '{"option_id":"po_01ma3jx334419bs0ydrvepsfxh"}'
    HTTP/1.1 200 OK
    Content-Type: application/json
    {"data":{"id":"01ma3jx32haxk6g9c8cz4jscp8","status":"scheduled","status_label":"Confirmed","service":"Lawn mowing","scheduled_date":{"date":"2026-12-24","label":"Thursday, December 24"},"window":{"start":"2026-12-24","end":"2026-12-24","label":"Dec 24"},"pro":{"name":"Avery","first_name":"Avery"},"notice":null,"last_move":{"from":{"date":"2026-12-22","label":"Tuesday, December 22"},"to":{"date":"2

#### 4.9 The events of that change carry the acting user's brand
    sqlite3 database.sqlite "select e.name, e.brand, u.name from analytics_events e join users u on u.id = e.user_id order by e.id"
    Reschedule Proposed | patchwell | Dana
    Reschedule Proposed | quillmoor | Avery
    Reschedule Accepted | quillmoor | Rowan
    Visit Moved | quillmoor | Rowan

### 5. One brand per visit, sign-in names unique per brand
#### 5.1 Every seeded visit pairs within its brand
    sqlite3 database.sqlite "select v.brand, c.brand, p.brand, count(*) from visits v join users c on c.id = v.customer_id left join users p on p.id = v.pro_id group by 1, 2, 3"
    patchwell | patchwell | patchwell | 6
    quillmoor | quillmoor | quillmoor | 6

#### 5.2 Assigning Quillmoor's Jules to one of Morgan's visits is refused by the database
    sqlite3 database.sqlite "pragma foreign_keys = on; update visits set pro_id = (select id from users where email = 'jules@quillmoor.test') where id = '01ma3jx2b179xmmfevpbvk2g7x';"
    Error in 2nd command line argument: FOREIGN KEY constraint failed
    pro of that visit after the attempt: dana@patchwell.test

#### 5.3 Patchwell's Kai can be assigned to it
    sqlite3 database.sqlite "pragma foreign_keys = on; update visits set pro_id = (select id from users where email = 'kai@patchwell.test') where id = '01ma3jx2b179xmmfevpbvk2g7x'; select u.email from visits v join users u on u.id = v.pro_id where v.id = '01ma3jx2b179xmmfevpbvk2g7x';"
    kai@patchwell.test
    (put back to Dana afterwards)

#### 5.4 The same email can exist once in each brand, not twice in one
    sqlite3 database.sqlite "insert into users (name, email, password, role, brand) values ('Morgan', 'morgan@patchwell.test', 'x', 'customer', 'quillmoor');"
    -> inserted: 2 rows with that email
    sqlite3 database.sqlite "insert into users (name, email, password, role, brand) values ('Morgan', 'morgan@patchwell.test', 'x', 'customer', 'quillmoor');"   (again)
    Error in 2nd command line argument: UNIQUE constraint failed: users.brand, users.email
#### 5.5 With both, each brand's sign-in finds its own Morgan
    curl -sS -i '-X' 'POST' 'http://localhost:8014/api/v1/auth/token' '-H' 'Accept: application/json' '-H' 'Content-Type: application/json' '-d' '{"email":"morgan@patchwell.test","brand":"quillmoor"}'
    HTTP/1.1 201 Created
    Content-Type: application/json
    {"data":{"token":"5|DaBoFA…","user":{"id":7,"name":"Morgan","role":"customer","brand":"quillmoor"}}}

    (the extra row removed afterwards)

## Part C: sign-in across the two brands, and events from a Quillmoor build

Against part A's API on port 8014, freshly seeded (`php artisan migrate:fresh --seed`), 2026-12-18T04:08:21Z. Each request:

```bash
curl -s -X POST http://localhost:8014/api/v1/auth/token -H 'Content-Type: application/json' -H 'Accept: application/json' -d '<body>'
```

| Body | Answer (token removed) |
| --- | --- |
| `{"email":"rowan@quillmoor.test","brand":"quillmoor"}` | `{"data": {"user": {"id": 4, "name": "Rowan", "role": "customer", "brand": "quillmoor"}}}` |
| `{"email":"morgan@patchwell.test","brand":"quillmoor"}` | `{"type": "urn:patchwell:problem:not_found", "title": "Not found.", "status": 404, "code": "not_found"}` |
| `{"email":"rowan@quillmoor.test","brand":"patchwell"}` | the same 404 |
| `{"email":"nobody@quillmoor.test","brand":"quillmoor"}` | the same 404: another brand's person and an unknown email answer alike |

After Rowan moved a visit in the Quillmoor build (`ui.md`, part C), `php artisan tinker --execute="echo json_encode(DB::table('analytics_events')->orderByDesc('id')->limit(2)->get(['id','name','brand','user_id'])->all());"` printed:

```json
[{"id":4,"name":"Visit Moved","brand":"quillmoor","user_id":4},{"id":3,"name":"Reschedule Accepted","brand":"quillmoor","user_id":4}]
```
