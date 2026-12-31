# API evidence for #105

Run on 2026-12-30. The original is `main` at `45ba908`. Both versions ran as the production image, on PostgreSQL 17 with 1,000,000 invented visits, in a virtual machine on one laptop. The report of #106 describes the data, the machine and the method.

| Criterion | Result | Where |
| --- | --- | --- |
| 1. Same answers | pass | The comparison below, and the suite |
| 2. Every zone and hour, clock changes | pass | `ListVisitsZonesTest.php` on both databases |
| 3. One instant per request | pass | The midnight test, seen failing on the old code |
| 4. Zones only for visits close to today | pass | The zones test, seen failing on the old code, and the query plan below |
| 5. The saved reference | pass | The comparison below |

## The saved answers

The original's answers were saved first. The new version got the same requests, and status, headers and body were compared.

| Set | Same |
| --- | --- |
| Lists with every page, single visits, notices, errors, limits, at 18:00 UTC | 1,079 of 1,079 |
| Lists and errors at 06:30 UTC, when the day differs between zones | 617 of 617 |
| 32 answers while visits change: a cutoff passes, a proposal expires, a pro is assigned, a move, an accept, a withdrawal | 32 of 32, and the same rows in the database |

Two of the answers in each of the first two sets are the 500s that #104 fixes. This branch does not have that fix.

## The query for the busiest pro

4,765 visits at 1,433 properties, with everything in memory:

| Zone query | Properties read | Pages of memory read | Time |
| --- | --- | --- | --- |
| Before | 1,433 | 4,897 | 13.4 ms |
| After | 7 | 34 | 0.2 ms |

## Speed

Three rounds, in turn, with the order changed each round. Every answer was a 200.

| `GET /visits` | Before, typical | After, typical | Before, p99 | After, p99 | PostgreSQL time per request |
| --- | --- | --- | --- | --- | --- |
| One at a time | 25.8 ms | 21.2 ms | 57.0 ms | 33.8 ms | 12.4 to 7.5 ms |
| 8 at once | 57.1 ms | 41.5 ms | 102.8 ms | 69.6 ms | 12.7 to 7.7 ms |
| The busiest pros, one at a time | 43.7 ms | 26.3 ms | 49.4 ms | 32.8 ms | 26.1 to 8.7 ms |

### With half a CPU

The live task has half a CPU for three processes, so the web role was also measured with half a CPU. There, with 8 requests at once, this query alone is **slower**. Four runs of each version, in alternating order:

| `GET /visits`, half a CPU, 8 at once | Before, typical | After, typical | App CPU per request |
| --- | --- | --- | --- |
| Its time spread over 4 cores | 266 to 272 ms | 290 to 294 ms | 16.1 to 17.6 ms |
| All on one core (two runs each) | 217 to 219 ms | 215 to 217 ms | 14.1 to 14.2 ms |

One request at a time it was still faster: 25.4 to 19.9 ms. The likely cause is that PHP's two threads wait less for PostgreSQL, so they run together more and get in each other's way. The one-core result fits that. How the live task spreads its half CPU is unverified. With persistent connections on top, the same case took 219 ms (#106).

The live demo has few visits, so no visible change is expected there: unverified.

## Suites

799 tests: PostgreSQL 798 passed and 1 skipped (race tests required), SQLite 778 passed and 21 skipped. PHPStan and Pint pass. `scripts/gate.sh api`: GATE GREEN.

## Not checked

- A visit that changes in the milliseconds between the zone query and the list ([`review.md`](review.md)).
