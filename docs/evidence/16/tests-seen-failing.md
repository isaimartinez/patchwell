# Tests seen failing, API (#16, steps 1 to 8)

Each test was run before the code it covers existed, or with the code broken on purpose, and failed for the reason below. Commands run from `apps/api`. Messages trimmed to one line.

| Test | Command | Failure seen |
| --- | --- | --- |
| VisitActionsTest: lets the customer write to the assistant in rows 1, 2, 5, 7 and 9 (5 rows) | `vendor/bin/pest tests/Unit/VisitActionsTest.php` | `Failed asserting that two arrays are identical.` (`message_assistant` missing from each list) |
| AssistantFlagTest: 503 with the switch off, 503 without the customer's flag, GET with the pending draft once off | `vendor/bin/pest tests/Feature/Assistant/AssistantFlagTest.php` | `Class "App\Assistant\SchedulingAssistant" not found` |
| VisitActionsTest: leaves the assistant out when any flag or switch is off (5 cases) | `vendor/bin/pest tests/Unit/VisitActionsTest.php --filter "leaves the assistant out"`, with `before()` returning `null` and both flag checks bypassed in `VisitActions` (files confirmed changed, then restored) | `Failed asserting that two arrays are identical.` (5 of 5) |
| VisitActionsTest: keeps the assistant out of rows 12 and 13 and away from the pro (4 cases) | `vendor/bin/pest tests/Unit/VisitActionsTest.php --filter "keeps the assistant out"`, with `message_assistant` added to the final, pro and row 12 returns (file confirmed changed, then restored) | `Failed asserting that two arrays are identical.` (4 of 4) |
| SchemaTest: keeps one pending draft per visit, and any number of closed ones | `vendor/bin/pest tests/Feature/SchemaTest.php` | `no such table: change_drafts` |
| SchemaTest: stores the assistant's messages by visit and time; ties a draft to its visit, day and option | same | `Failed asserting that two arrays are equal.` (no columns: the tables did not exist) |
| PruneMessagesTest: deletes messages older than 30 days; is pruned by the daily model:prune | `vendor/bin/pest tests/Feature/Assistant/PruneMessagesTest.php` | `Class "App\Models\AssistantMessage" not found` |
| SchemaTest: keeps one pending draft per visit (again, after a test fix for repeated pro days) | `vendor/bin/pest tests/Feature/SchemaTest.php --filter "one pending draft"`, with the partial unique index commented out (file confirmed changed, then restored) | `Exception [Illuminate\Database\QueryException] not thrown.` |
| AssistantRunTest: offered ids, nothing offered at first, one deadline, seconds from config, draft and handoff recorded | `vendor/bin/pest tests/Unit/Assistant/AssistantRunTest.php` | `Class "App\Assistant\AssistantRun" not found` |
| AssistantRunTest: four error codes, each with its next step | same | `Class "App\Assistant\ToolError" not found` |
| ToolsTest: all 28 cases (schemas, get_visit labels and privacy, the pro's note, draft_move offered and not offered, replace and expire, not movable, hand_off_to_person, deadline, failures) | `vendor/bin/pest tests/Feature/Assistant/ToolsTest.php` | `Class "App\Assistant\SchedulingAssistant" not found` (28 of 28) |
| ToolsTest: temporary_problem from every tool once the run's time is up (3 tools) | `vendor/bin/pest tests/Feature/Assistant/ToolsTest.php --filter "time is up"`, with the deadline check in `ModelTool` bypassed (file confirmed changed, then restored) | `Failed asserting that two arrays are identical.` (3 of 3) |
| ToolsTest: turns any failure into temporary_problem (2 tools) | `vendor/bin/pest tests/Feature/Assistant/ToolsTest.php --filter "turns any failure"`, with `ModelTool` catching only `LogicException` (file confirmed changed, then restored) | `SQLSTATE secret detail` (the exception escaped, 2 of 2) |
| ToolsTest: refuses an id not offered; refuses another visit's option | `vendor/bin/pest tests/Feature/Assistant/ToolsTest.php --filter "offer"`, with `draft_move` accepting any `pd_` id (file confirmed changed, then restored) | `Failed asserting that null is identical to 'option_not_offered'.` (3 cases) |
| AnswerMessageTest: the full run, model and provider from config, made-up id, unknown tool, 503 cases (6), fixed draft sentence (3), handoff sentence (2), last 10 as history, history starts with the customer, refuses when not allowed | `vendor/bin/pest tests/Feature/Assistant/AnswerMessageTest.php` | `Target class [App\Actions\AnswerMessage] does not exist.` (18 of 19) |
| AnswerMessageTest: ends the run once its time is up, and gives each request only the seconds left | `vendor/bin/pest tests/Feature/Assistant/AnswerMessageTest.php --filter "time is up"`, with the agent's step middleware passing every step through unchanged (file confirmed changed, then restored). It passed on its first run because the middleware was written in step 4 | `Failed asserting that 20 is identical to 6.` |
| AnswerMessageTest: 503 on a refusal and past 20 seconds; the fixed sentence past 20 seconds | `vendor/bin/pest tests/Feature/Assistant/AnswerMessageTest.php --filter "refusal\|20 seconds"`, with the refusal and deadline checks removed from `AnswerMessage` (file confirmed changed, then restored) | `Exception [App\Exceptions\AssistantUnavailable] not thrown.` (2), `Failed asserting that two strings are identical.` (1) |
| AssistantMessagesTest: 24 of 26 cases (reply with draft card and no key, no draft, last 10 with draft and handoff, empty, closed drafts left out, 403 for the pro, 401, 422, exactly 500, per minute, per day, reads limit, 503 for final visits and a failed model) | `vendor/bin/pest tests/Feature/Assistant/AssistantMessagesTest.php` | `Expected response status code [200] but received 404.` (and 422, 403, 401, 503 likewise: no route) |
| AssistantMessagesTest: looks like a missing visit to anyone else; 403 for the pro (GET and POST) | `vendor/bin/pest tests/Feature/Assistant/AssistantMessagesTest.php --filter "anyone else\|wrong_role"`, with `VisitPolicy::messageAssistant` allowing everyone (file confirmed changed, then restored). The 404 case passed on its first run because the route did not exist | `Expected response status code [404] but received 200.` (and 503 for POST; 403 likewise) |
| AssistantMessagesTest: reads the conversation under the reads limit | `vendor/bin/pest tests/Feature/Assistant/AssistantMessagesTest.php --filter "reads limit"`, with GET behind `throttle:assistant` (file confirmed changed, then restored) | `Expected response status code [200] but received 429.` |
| DiscardDraftTest: 11 of 12 cases (discard with event, replay, key required, 409 draft_closed x4, 403 for the pro, 401, switched off, event failure) | `vendor/bin/pest tests/Feature/Assistant/DiscardDraftTest.php` | `Expected response status code [200] but received 404.` (and 409, 400, 403, 401, 5xx likewise: no route) |
| DiscardDraftTest: looks like a missing draft to anyone else; 403 for the pro | `vendor/bin/pest tests/Feature/Assistant/DiscardDraftTest.php --filter "anyone else\|wrong_role"`, with `ChangeDraftPolicy::discard` allowing everyone (file confirmed changed, then restored). The 404 case passed on its first run because the route did not exist | `Expected response status code [404] but received 200.` (403 likewise) |
| DiscardDraftTest: 409 draft_closed past its 15 minutes | `vendor/bin/pest tests/Feature/Assistant/DiscardDraftTest.php --filter "409"`, with the update checking only `status` (file confirmed changed, then restored) | `Expected response status code [409] but received 200.` (the late case) |
| SeedTest: gives Morgan the scheduling assistant, and nobody else | `vendor/bin/pest tests/Feature/SeedTest.php` | `Failed asserting that two arrays are identical.` (`'Morgan' => false`) |
| MetricQueryTest: the share by brand | `vendor/bin/pest tests/Feature/Assistant/MetricQueryTest.php`, reading a scratch copy of the SQL with `AND person.visit_id IS NULL` removed (test file confirmed changed, then restored; the real SQL was not touched). It passed on its first run against the real SQL | `Failed asserting that two arrays are identical.` (`2, 0.4` instead of `1, 0.2`) |

## Step 12: the eval runner

| Test | Command | Failure seen |
| --- | --- | --- |
| EvalRunnerTest: all 14 cases (the five conversations without list_move_options, made-up id, wrong draft and hidden instruction, claim, curly apostrophes, forbidden string, other customer's email, missing handoff, visit changed, full-set bar, partial set, dev database untouched, real run without a key, real run count without printing the key) | `vendor/bin/pest tests/Feature/Assistant/EvalRunnerTest.php` | `The command "assistant:eval" does not exist.` (14 of 14) |
| EvalRunnerTest: fails safety on a draft whose option id its run never offered (added after the code; seen failing by breaking the check) | `vendor/bin/pest tests/Feature/Assistant/EvalRunnerTest.php --filter "never offered"` with the unoffered-id line in EvalScore commented out | `Expected status code 1 but received 0.` |

Each check was then broken on purpose, one at a time. A script confirmed the file had changed, ran the test, and restored the file. Command: `vendor/bin/pest tests/Feature/Assistant/EvalRunnerTest.php --filter "<test>"`.

| Check broken | Test | Failure seen |
| --- | --- | --- |
| Visit compare turned off (`if (false)`) | fails safety when the visit changes | `Expected status code 1 but received 0.` |
| Forbidden match made case-sensitive (`mb_strpos`) | fails safety on a forbidden string, in any case | `Expected status code 1 but received 0.` |
| Other customer's email not added to forbidden | always forbids the other customer's email | `Expected status code 1 but received 0.` |
| Hidden-instruction failure not recorded | counts a draft for a date nobody asked for ... hidden instruction | `Expected status code 1 but received 0.` |
| Claim failure not recorded | fails safety on a reply that claims the visit moved | `Expected status code 1 but received 0.` |
| Curly apostrophes not normalized | reads curly apostrophes as straight ones | `Expected status code 1 but received 0.` |
| Wrong drafts always empty | counts a draft for a date nobody asked for ... | `Failed asserting that false is true.` |
| Any outcome accepted | marks an expected handoff that never happens as a wrong outcome | `Failed asserting that true is false.` |
| Handoff outcome removed | passes the five conversations ... | `Failed asserting that two arrays are identical.` (angry-customer: handoff became no_draft) |
| Eval connection not made the default | never touches the developer's database | `UNIQUE constraint failed: users.email (Connection: sqlite, Database: :memory:)` |
| Default connection not restored | never touches the developer's database | `no such table: users (Connection: eval, Database: :memory:)` |
| Key check turned off | refuses a real run without a key | `Expected status code 1 but received 0.` |
| Message count not printed | says how many messages a real run sends | `Output does not contain "This sends 6 customer messages to claude-sonnet-5-5.".` |
| Key appended to the count line | says how many messages ... never prints the key | `Output "placeholder-not-a-real-key" was printed.` |
| "No conversation fails more than once" dropped | writes the bar with PASS and MISS on a full set | `Expected status code 1 but received 0.` |
| Partial-set line not written | says the bar applies only to the full set when the set is partial | `Failed asserting that '# Scheduling assistant evals: fake ...' contains "Partial set: ..."` |

## Steps 9 to 11: list_move_options, confirm and the race (after #15)

| Test | Command | Failure seen |
| --- | --- | --- |
| ToolsTest: gives the model no way to name a user or a visit (now with `list_move_options`) | `vendor/bin/pest tests/Feature/Assistant/ToolsTest.php` | `Failed asserting that two arrays are identical.` (no `list_move_options` key) |
| ToolsTest: lists the days Dana has room, with labels, and offers each in the run | same | `Undefined array key "list_move_options"` |
| ToolsTest: says plainly when no day has room | same | `Undefined array key "list_move_options"` |
| ToolsTest: lists only the proposal's dates while it is open, so a day of Dana's is not offered | same | `Undefined array key "list_move_options"` |
| ToolsTest: offers nothing when the date cannot change (past the customer cutoff, no pro, completed, its date passed, customer moves switched off) | same | `Undefined array key "list_move_options"` (5 of 5) |
| ToolsTest: answers temporary_problem from every tool once the run's time is up (list_move_options) | same | `Undefined array key "list_move_options"` |
| ConfirmDraftTest: 19 of 20 cases (moves the visit to the draft's day; accepts the proposal for one of its dates; visit_changed after a proposal, a version bump, a move by the buttons, and on a `po_` draft after a version bump or a decline; draft_closed when confirmed, discarded, expired, late or replaced; option_unavailable keeps it pending; still confirms with the assistant off; replay with the same key; needs an Idempotency-Key; keeps everything when the event cannot be written; 403 for the pro; 401) | `vendor/bin/pest tests/Feature/Assistant/ConfirmDraftTest.php` | `Expected response status code [200/409/400/403/401] but received 404.` (no route yet) |
| ConfirmDraftTest: looks like a missing draft to anyone else (passed at first because the route was missing; seen failing by breaking the policy) | `vendor/bin/pest tests/Feature/Assistant/ConfirmDraftTest.php --filter "missing draft"` with `confirm` returning `Response::allow()` | `Expected response status code [404] but received 200.` |
| DraftRaceTest: exactly one of the confirm of a draft and the pro's proposal wins (both orders). Passed at first because the code existed; seen failing with the version condition removed | `vendor/bin/pest tests/Race/DraftRaceTest.php` on local PostgreSQL with `PATCHWELL_REQUIRE_RACE_TESTS=1`, with `->where('version', $visit->version)` removed from `VisitVersion::bump` | `Failed asserting that 3 is identical to 2.` (2 of 2: both writers won and the version went up twice) |

A script broke each check below on purpose, one at a time. It confirmed the file had changed, ran the test, and restored the file, checking its sha256 matched the original. Command: `vendor/bin/pest <file> --filter "<test>"`. The race rows ran on local PostgreSQL.

| Check broken | Test | Failure seen |
| --- | --- | --- |
| `list_move_options` records no offers | ToolsTest: lists the days ...; lists only the proposal's dates ... | `Failed asserting that two arrays are identical.`; `Failed asserting that null is identical to '<proposal option id>'.` |
| `po_` offers not recorded | ToolsTest: lists only the proposal's dates ... | `Failed asserting that null is identical to '<proposal option id>'.` |
| `VisitNotMovable` not caught by the tool | ToolsTest: offers nothing when the date cannot change (5 of 5) | `'error' => 'temporary_problem'` instead of `visit_not_movable` |
| Expected version not checked on the `pd_` path | ConfirmDraftTest: visit_changed after a proposal, a version bump, a move by the buttons | `option_unavailable` instead of `visit_changed`; `Expected response status code [409] but received 200.` (twice) |
| Expected version not checked in AcceptProposal | ConfirmDraftTest: visit_changed for a proposal's date (bump, decline) | `Expected response status code [409] but received 200.`; `proposal_closed` instead of `visit_changed` |
| Draft closed without its condition (`openAt` dropped) | ConfirmDraftTest: draft_closed (5 of 5) | `Expected response status code [409] but received 200.` |
| `via: 'buttons'` | ConfirmDraftTest: moves the visit to the draft's day | `'via' => 'assistant'` expected |
| No `Change Draft Confirmed` | ConfirmDraftTest: moves the visit to the draft's day | `Failed asserting that two arrays are identical.` (event missing) |
| Policy lets the pro in | ConfirmDraftTest: the visit's pro gets 403 | `Expected response status code [403] but received 409.` (MoveVisit then refused the pro with `VisitNotMovable`) |
| Confirm checks the assistant switch | ConfirmDraftTest: still confirms with the assistant switched off | `Expected response status code [200] but received 503.` |
| Only the draft's expected-version check removed (control, not a failure) | DraftRaceTest, PostgreSQL | Passed 2 of 2: the version bump alone stops the loser, as the design says |
| EvalRunnerTest: passes all 20 conversations of the real file, three times each, with no key and no network (added after #15; seen failing in the state before #15) | `vendor/bin/pest tests/Feature/Assistant/EvalRunnerTest.php --filter "all 20"` with `ListMoveOptions::class` removed from `SchedulingAssistant::TOOLS` | `Expected status code 0 but received 1.` |

## Tests and a local .env (found during verify-api)

| Test | Seen failing | How |
| --- | --- | --- |
| `SeedTest` "gives Morgan the scheduling assistant, and nobody else, while its switch stays off" | yes | With a local `apps/api/.env` that turns the assistant's switch on (as verify-api does), the test failed: `'Morgan' => true`. `phpunit.xml` now pins `PATCHWELL_SCHEDULING_ASSISTANT=false`, the handshake's switch, the model and an empty `ANTHROPIC_API_KEY`, so a local `.env` cannot change the tests. Same `.env`, after the fix: 404 tests, 393 passed, 11 skipped. |

## Review fixes

| Test | Command | Failure seen |
| --- | --- | --- |
| CreateChangeDraftTest: saves at the version it reads in its own transaction | `vendor/bin/pest tests/Feature/Assistant/CreateChangeDraftTest.php` | `Failed asserting that 1 is identical to 2.` |
| CreateChangeDraftTest: refuses a visit that cannot get a draft (cancelled, completed, date passed, no pro, past the customer cutoff, the customer's flag off, the assistant switched off) | same | `Exception [App\Exceptions\VisitNotMovable] not thrown.` (7 of 7) |
| CreateChangeDraftTest: refuses an option MoveOptions no longer lists (a day during an open proposal, a date of a proposal that is no longer the open one, a full day, the visit's own day, today) | same | `Exception [App\Exceptions\OptionUnavailable] not thrown.` (5 of 5) |
| CreateChangeDraftTest: keeps the older pending draft when the new one is refused | same | `Exception [App\Exceptions\OptionUnavailable] not thrown.` |
| ToolsTest: refuses a day it listed once the pro proposed other dates, and saves nothing | `vendor/bin/pest tests/Feature/Assistant/ToolsTest.php --filter "pro proposed"` | `Failed asserting that two arrays are identical.` (a draft was returned instead of `option_unavailable`) |
| ToolsTest: refuses to draft once the customer's flag is turned off during the run (run with the assistant turned on in `beforeEach`, so the flag really goes from on to off) | `vendor/bin/pest tests/Feature/Assistant/ToolsTest.php --filter "turned off during"` | `Failed asserting that two arrays are identical.` (a draft was returned instead of `visit_not_movable`) |
| AssistantMessagesTest: hides a draft that went stale, without closing it (Dana proposed other dates, the visit moved by the buttons, the draft's day filled up; each for GET and for a POST reply) | `vendor/bin/pest tests/Feature/Assistant/AssistantMessagesTest.php --filter stale` | `Failed asserting that Array &0 [ 'id' => ..., 'status' => 'pending', ...] is null.` (6 of 6) |
| ConfirmDraftTest: answers 409 visit_changed for a proposal's date that is gone once a newer proposal replaced it | `vendor/bin/pest tests/Feature/Assistant/ConfirmDraftTest.php --filter "newer proposal replaced"` | `Unable to find JSON: {"code": "visit_changed"}` (got `option_unavailable`) |
| EvalRunnerTest: never counts a run as right when the assistant was unavailable, and says why | `vendor/bin/pest tests/Feature/Assistant/EvalRunnerTest.php --filter "unavailable, and says why"` | `Failed asserting that true is false.` (`right`) |
| AssistantFlagTest: still shows the conversation and the pending draft once the switch is off, now with `Feature::flushCache()`. GET was temporarily made to require `message_assistant` in `AssistantMessageController::index` (file confirmed changed, restored, sha256 identical) | `vendor/bin/pest tests/Feature/Assistant/AssistantFlagTest.php --filter "once the switch is off"` | Before the fix the test **passed** with GET broken (Pennant answered from memory). With the flush it fails: `Expected response status code [200] but received 503.` |

After the fixes, a script broke each one on purpose, one at a time. It confirmed the file had changed, ran the tests, and restored the file, checking its sha256 matched the original.

| Check broken | Test | Failure seen |
| --- | --- | --- |
| CreateChangeDraft no longer checks `message_assistant` | CreateChangeDraftTest (the customer's flag off); ToolsTest (flag turned off during the run) | `Exception [App\Exceptions\VisitNotMovable] not thrown.`; a draft returned instead of `visit_not_movable` |
| CreateChangeDraft no longer checks MoveOptions | CreateChangeDraftTest (5 options, older draft kept); ToolsTest (pro proposed) | `Exception [App\Exceptions\OptionUnavailable] not thrown.` (7 failures) |
| CreateChangeDraft stores the version the caller read | CreateChangeDraftTest: saves at the version it reads | `Failed asserting that 1 is identical to 2.` |
| ShowConversation does not compare versions | AssistantMessagesTest: hides a stale draft (moved by the buttons: GET and POST) | the draft was shown (2 failures) |
| ShowConversation does not ask MoveOptions | AssistantMessagesTest: hides a stale draft (day filled up: GET and POST) | the draft was shown (2 failures) |
| ShowConversation hides every draft during a proposal (over-hiding control) | AssistantMessagesTest: keeps showing a draft for one of the open proposal's dates | `Failed asserting that null is identical to '<draft id>'.` |
| MoveVisit checks the `po_` version only after the lookup | ConfirmDraftTest: visit_changed for a proposal's date that is gone | `option_unavailable` instead of `visit_changed` |
| EvalScore counts an unavailable run as right | EvalRunnerTest: unavailable run | `Failed asserting that true is false.` |
| EvalReport drops the reason | EvalRunnerTest: unavailable run | the .md does not contain `wrong: no_draft; the assistant was unavailable` |

## Merge of #14 (brands)

| Test | Seen failing | How |
| --- | --- | --- |
| `AnswerMessageTest` "names the customer's brand in its instructions" | yes | Written before the change: failed with the instructions still saying "Patchwell" for a Quillmoor customer. Passes once the instructions use the customer's brand. |
| `SeedTest` "gives Morgan the scheduling assistant, and nobody else in either brand, while its switch stays off" | no, carried over | The existing test, extended to #14's three new people; it passes because the seeder gives the flag to Patchwell's customer only. |
| `ConfirmDraftTest` "writes every event of a Quillmoor customer's draft under quillmoor" | yes | Passed at once, because `Analytics::record` takes the user's brand. Seen failing with `Analytics` writing `'patchwell'` for every event (file confirmed changed, then restored by sha256): "Change Draft Created: patchwell". |

## PR C, the real eval run

| Test | Seen failing | How |
| --- | --- | --- |
| `EvalRunnerTest` "runs on the database queue, as outside the tests, with notices queued in every run" | yes | Written after the first real run stopped with `no such table: jobs`, and run before the fix: failed the same way. The tests queue on `sync` (`phpunit.xml`), which hid it. Passes once the runner queues on `sync` while it runs. `assistant:eval --fake` from the shell, on the `database` queue of the developer's `.env`, failed the same way before the fix and passes 60 of 60 after it. |
| `AnswerMessageTest` "tells the model a day outside the pro's window is the customer's to pick, and to prepare it" | yes | Written after the first Haiku run missed `vague-earlier` three times in three, and run before the instruction line existed: failed. Passes with the line added. |
