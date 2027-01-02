# Plan for #106: Persistent connections or Octane: measure both and recommend one

Status: approved by the owner in chat on 2026-12-30

## Summary
Both options are built on #105's final query, in the copy used for the first test, and measured in the same virtual machine with the same data and method. Each one is then checked for connections and for anything left between requests. The pull request adds the report, the scripts that repeat it and the raw results. It does not change the product: adopting the recommended option gets its own ticket.

## Unknowns
- **The live connection limit.** The live database is a `db.t4g.micro`. Its limit comes from its memory, and nobody has read it on the server: unverified. The measured counts are compared with a calculated limit, marked as calculated, unless the owner runs `SHOW max_connections` there.
- **How many threads the live server starts.** FrankenPHP picks the number from the CPUs it sees. The live task has half a CPU and 1 GB for three processes. Assumption: a second, short run with half a CPU shows how each option behaves there. It is not the live server, and the report says so.
- **The numbers of the options that were left out.** Node, Rust and the cache add no code here. Assumption: the report keeps their measured numbers in one table, marked as not repeatable from this repository.
- **What the command repeats.** Assumption: the original, the query, and the two options of this ticket.

## The rule, written before measuring
Persistent connections win unless Octane earns its cost, because they are one line, and Octane is a new dependency that keeps the whole application in memory.

1. An option that leaves anything between requests, answers differently, or goes over the connection limit is out.
2. If both are safe, Octane is recommended only when, with 8 requests at once, its typical time **and** its p99 are both at least 20% lower than with persistent connections, in every round.
3. Otherwise, persistent connections. If both are out, neither.

## Risks
- **Noise on one machine.** At least four rounds, with the order changed in each one. A round is thrown away only whole, for every option, and the report says which and why.
- **A frozen clock hides a clock that got stuck.** The speed runs use a fixed time. The checks between requests run once more with the real clock.
- **An open transaction left on a kept connection.** Checked by cutting requests in the middle of a change, then looking for open transactions and locks in PostgreSQL.
- **The nightly reset drops every table while connections stay open.** Checked by running it under load.
- **The benchmark lives in a temporary folder that a restart can clear.** The first step copies the scripts into the branch. The virtual machine is not deleted before this ticket ends.
- **Private data in a public repository.** Every person, address and token is invented. The raw results hold only times, counts and status codes. `scripts/scan-private.sh` runs before each commit.
- **Size.** Raw results are data, not code: under 1.5 MB, in their own commit.

## Steps
1. **Keep the scripts.** Copy the seed, the load generator, the comparison and the runner into the branch, clean them up, and take out the paths of this machine. The fixed clock and the higher read limit stay a patch that is applied only when the test images are built. Files: `scripts/bench/`. Criteria: 1, 6.
2. **Build the options.** Two branches in the copy, on #105's final code: query with persistent connections, and query with Octane. Criteria: 1.
3. **Measure.** Four options in turn: original, query, query with persistent connections, query with Octane. One and 8 requests at once, at least four rounds, then the short run with half a CPU. Files: `docs/performance/results/`. Criteria: 1.
4. **Count connections.** Read `pg_stat_activity` at rest, at 8 and at 64 requests at once, and after the load ends. Add the scheduler and the queue worker, and double it for a deploy. See what each option answers when the limit is reached. Criteria: 2.
5. **Look for anything left behind.** On one worker, so that requests share it: two people in turn, then a request with no token; a feature flag turned off between two requests; a request cut in the middle of a change; connection settings before and after; memory over 10,000 requests; the real clock. Files: `scripts/bench/leaks-test.sh`. Criteria: 3.
6. **Break it.** The nightly reset under load, then a restart of PostgreSQL. Count the failed requests and the time to recover. Criteria: 4.
7. **Compare the answers.** The 1,079 saved answers, the 617 lists at 06:30 UTC and the 32 answers while visits change, plus the API suite on PostgreSQL with each option. Criteria: 5.
8. **Write the report.** The first test and this one, the rule above and its result, limits, the command, and what is unverified. Run the command from a clean copy before writing that it works. Update the status. Files: `docs/performance/visit-list.md`, `docs/STATUS.md`. Criteria: 6.

## Files to touch
- `docs/performance/visit-list.md` (new): the report.
- `docs/performance/results/` (new): raw times of every request, one line per run, and the list of answers compared.
- `scripts/bench/run.sh` (new): the one command. It builds, loads the data, measures and prints the tables.
- `scripts/bench/seed.sql`, `scripts/bench/load.js`, `scripts/bench/compare.js`, `scripts/bench/analyze.js`, `scripts/bench/clock.patch` (new): what it uses.
- `scripts/bench/leaks-test.sh` (new): the checks of steps 4, 5 and 6.
- `docs/STATUS.md`: #104, #105 and #106.

No file in `apps/` or `infra/` changes.

## Tests to write
- `scripts/bench/leaks-test.sh`, tests between requests: person, token, flag, clock, transaction, locks, settings and memory. Each check is first seen failing with a leak made on purpose in the copy (criterion 3).
- `scripts/bench/leaks-test.sh`, tests of the connection count and of recovery (criteria 2, 4).
- `scripts/bench/compare.js`, tests of the answers: seen failing on a changed body and a changed status (criterion 5).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1, 2, 3 | `scripts/bench/run.sh`, with every round in `docs/performance/results/` |
| 2 | 4 | `scripts/bench/leaks-test.sh` |
| 3 | 5 | `scripts/bench/leaks-test.sh` |
| 4 | 6 | `scripts/bench/leaks-test.sh` |
| 5 | 7 | `scripts/bench/compare.js`, and the API suite on PostgreSQL |
| 6 | 1, 8 | `scripts/bench/run.sh` from a clean copy, and `scripts/scan-private.sh` |

## Analytics events
- None.

## Out of scope
- Turning on persistent connections or Octane in the product or on the live demo.
- Any code in Node or Rust, and the cache.
- Load on the live demo.
- Deleting the virtual machine. The owner decides once this ticket ends.
