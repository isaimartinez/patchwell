# Review of #16

Three reviewers: correctness, architecture, integration. Every finding was checked against the code.

## Confirmed
### High
- None.
### Medium
- `apps/api/app/Actions/ShowConversation.php:42` (integration): a pending draft is sent even when it can no longer be confirmed: after a 409 `visit_changed` or `option_unavailable` the draft stays pending by design, and GET and every reply still return it. Failure: confirm a draft after the visit moved by the buttons → 409; reopen the chat → the same card again, which can only fail; each later reply in the app repeats the "This visit changed…" note. Seen in the browser during verify-ui. Fixed in c02fef8: only a draft at the visit's current version whose option is still listed is shown; the app no longer redraws a settled draft (abd7731).
- `apps/api/app/Assistant/Tools/DraftMove.php:64` (architecture, with correctness): the rule for who may get a draft lived in the tool, copied by hand from VisitActions, and `CreateChangeDraft` checked nothing; the option was not checked against the visit as it is at the write. Failure: `list_move_options` offers `pd_X`, the pro then proposes, and `draft_move(pd_X)` in the same run saves a "Move to X" card while a proposal is open (rule 11); its confirm answers 409 `option_unavailable` and the app says the day "was just taken". Fixed in c02fef8: `CreateChangeDraft` asks VisitActions for `message_assistant` and MoveOptions for the option at the write.
- `apps/api/app/Assistant/Evals/EvalScore.php:44` (correctness): a turn that ended in `assistant_unavailable` was scored as a right outcome for a `no_draft` conversation. Failure: with a bad key or an outage, the 10 `no_draft` conversations count as right, about 30 of 60 for a model that never answered. Fixed in c02fef8.
- `apps/mobile/src/app/visits/[id]/assistant.tsx:348` (architecture): nothing on the chat screen had exit motion; a replaced or closed card and the working placeholder vanished, and an outcome that replaced a card appeared without motion. Failure: the card leaves with a jump instead of identity.md's quick fade. Fixed in abd7731.
### Low
- `apps/api/app/Actions/MoveVisit.php:72` (correctness): for a `po_` draft the option was looked up in the latest proposal before the draft's visit version was checked. Failure: draft `po_A`, the visit changes and the option is gone → 409 `option_unavailable` ("was just taken") instead of `visit_changed`. Fixed in c02fef8.
- `apps/mobile/src/app/visits/[id]/assistant.tsx:219` (integration): a 503 caused by the assistant being switched off mid-chat was drawn as "the model failed", and the composer stayed. Failure: switch off while the chat is open → every message gets 503 and the customer can keep writing. Fixed in abd7731: a 503 refetches the visit, so the screen follows `allowed_actions`.
- `apps/mobile/src/components/chat-bubble.tsx:50` (architecture): bubble and placeholder widths typed as percentages in components. Failure: they cannot be tuned from `src/theme`, against CLAUDE.md. Fixed in abd7731.
- `apps/api/tests/Feature/Assistant/AssistantFlagTest.php:46` (correctness): the test turned the flag on through Pennant's facade and the switch off without `Feature::flushCache()`, so the switch was never really off in it. Failure: a GET that required `message_assistant` would still pass the test. Fixed in c02fef8.

## Dismissed
- The branch's size, about 7,400 changed lines (architecture). Reason: the branch is not opened as one pull request. The approved plan splits it into PRs A (API behind the flag), B (app) and C (evals and the real run), each with its own evidence.
- `docs/evidence/16/api.md:16`, criterion 8 not met (correctness). Reason: true, and stated in the evidence. The real eval run needs the owner's key and OK, and it goes in PR C, the only one that closes #16. PRs A and B say "Part of #16".
- `apps/mobile/src/app/visits/[id]/assistant.tsx:286`, "A person has this visit" decided by the app (architecture). Reason: `handed_off` is the API's own statement that a person has this chat, and the visit screen shows the same "A person has this visit" after a handoff. The app compares nothing.
- `apps/mobile/src/theme/requests.ts:8`, the 500-character limit copied into the app (architecture). Reason: the API stays the authority and answers 422 to a longer message. The limit is part of the contract in section 7, and the composer's copy of it only stops typing past it, so a change to it is a contract change made on both sides.
- `apps/api/app/Actions/AnswerMessage.php:100`, no analytics event for a message (architecture). Reason: the approved plan records this choice under Unknowns. The metric counts drafts and handoffs, and every change writes its event in its transaction.
- Reduced motion and the Working state unverified in the browser (architecture, note). Reason: true, and said in `ui.md`. Jest covers both, and the owner's check of macOS "Reduce motion" is asked for separately.
- `docs/evidence/16/timeline.md:8` out of date (architecture, note). Reason: it was updated during the review.

## Fixes applied
- c02fef8 fix(api): review fixes for the assistant
- abd7731 fix(app): review fixes for the assistant screen

The tool now answers `option_unavailable` for an option that is no longer listed (as `/move` does), with the next step "List the options again".

GATE GREEN after the fixes: 429 API tests, 255 app tests. PostgreSQL with the race tests: 429 tests, 428 passed, 1 skipped. Fake evals after the fixes: safety 60 of 60, right 60 of 60, wrong drafts 0.
