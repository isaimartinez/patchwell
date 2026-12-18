# Review of #14, part C (Quillmoor)

Three reviewers ran from their agent files in `.claude/agents/`, read-only with Read, Grep and Glob: correctness, architecture and integration. They had the plan, the diff of part C against part B and the evidence. Every finding was checked against the code or the browser before sorting it. Several were raised by more than one reviewer; each is listed once.

## Confirmed
### High
- None.
### Medium
- `CLAUDE.md:27` (architecture): Quillmoor's `fonts/OFL.txt` names the upstream projects and a real company's GitHub organization, as Patchwell's does, and the exception for license files was written only in the mobile README. Failure: an agent applying CLAUDE.md as written removes the copyright line and breaks the font license. Fixed in c3215ea: CLAUDE.md says a font's license keeps its upstream copyright lines word for word.
- `docs/evidence/14/ui.md:34` (all three): the plan and part B's evidence promised a reduced-motion check, and part C could not do it in the browser. Failure: a reader takes line 34 as done, and the PR ticks a Definition of done box that was not met. Fixed in c3215ea: line 34 no longer promises it, "Not covered" says why it is unverified, and the PR leaves the box unchecked.
### Low
- `docs/evidence/14/ui.md:65` (all three): the 5xx error state was not produced in either brand, and the "API stopped" row gave a cause that was not checked. Failure: the grid read as complete, and the stated cause was wrong. Fixed in c3215ea: the error state was produced in both brands with a server answering 500 (three 500s, then "We couldn’t load this visit" with "Try again"). The "offline" screen seen first was a paused retry in the hidden browser pane; that behavior from #12 and #13 is written up as a finding of its own.
- `apps/mobile/brands/quillmoor/brand.json:126` (integration): the app's sample people and the seeded people are typed in two places with no test between them. Failure: renaming a person on one side leaves the gate green and that sign-in button answers 404. Fixed in c3215ea: a Pest test reads every brand folder's `demoPeople` and checks each is seeded with that role; seen failing on a changed role.
- `docs/evidence/14/timeline.md:17` (integration, architecture): no gate run and no Quillmoor run of the app suite were recorded. Failure: "`scripts/gate.sh` is green" was unverified for this PR. Fixed: the gate ran green at 04:15:26Z and again after the fixes, `EXPO_PUBLIC_BRAND=quillmoor npx jest` passed 254, and both are recorded.
- `docs/evidence/14/ui.md:12` (correctness): "Parts B and C walk every screen in both brands" overstated the coverage. Failure: a reader of part A's section takes the coverage as complete. Fixed in c3215ea.
- `docs/evidence/14/ui.md:47` (correctness): it said `expo config` gives the name `quillmoor`; the name is `Quillmoor`. Failure: a claim that does not match the config. Fixed in c3215ea.
- `docs/evidence/14/ui.md:59` (correctness): "closed with …" was not shown by the screenshots. Failure: a claim the evidence cannot back. Fixed in c3215ea: it says what was seen after each tap.
- `docs/evidence/14/ui.md:69` (correctness): the cross-brand sign-ins and the events had no transcript. Failure: nobody could reproduce them. Fixed in c3215ea: `api.md` has the command, each answer and the query output.
- `docs/evidence/14/ui.md:62` (architecture): "word for word, one after the other" left out the separator line, and nothing tied the font files to the npm versions. Failure: the font source could not be checked from the repo. Fixed in c3215ea: the separator is mentioned, the tarballs match the registry's `dist.integrity`, and each `.ttf` matches its tarball by sha256.
- `docs/evidence/14/ui.md:38` (architecture): "two web builds from the same code" while four Patchwell cells link part B screenshots. Failure: a reader assumes all Patchwell screens were taken on part C's commit. Fixed in c3215ea: the sentence and the "(part B)" labels say which commit each screenshot is from.

## Dismissed
- `apps/mobile/src/__tests__/wordmark-test.tsx:36` (integration): the plain wordmark test checks only the day colors. Reason: night is off and no screen renders the night wordmark; the night colors pass the schema's contrast tests. It belongs with the ticket that turns night on.
- `apps/mobile/app.config.ts:23` (architecture): the bundle id `com.quillmoor.app` implies a domain whose owner is unverified. Reason: the demo publishes no native build, and the id follows the existing `com.patchwell.app` pattern. The name itself was checked with one web search in the plan; unverified beyond that, as the plan says.
- `apps/mobile/src/app/visits/[id].tsx:174` (architecture, side note): a failing request in a background tab is shown as "offline". Reason: it is behavior from #12 and #13, the same in every brand; part C writes it up and leaves it for its own ticket.

## Fixes applied
- c3215ea fix: review of the Quillmoor part
