# Plan for #105: The visit list reads zones only for the days that need them

Status: approved by the owner in chat on 2026-12-30

## Summary
`ListVisits` stops reading the zone of every property a person has visits at. A date from "today" in UTC+14 on is today or later everywhere, and a date before "today" in UTC-12 is over everywhere, so only the visits dated in between need their property's zone. One file changes. No index, no migration and no change in the answers.

## Unknowns
- **How much it helps with the live data.** Measured only on 1,000,000 invented visits: 56.0 to 40.4 ms at 8 requests at once, and 42.4 to 25.2 ms for the busiest pros, one at a time. The live demo has few visits, so no visible change is expected there. Unverified.
- **One instant per request** is not in the measured version, which asks for the time more than once, as `main` does. Assumption: it belongs here, since the change is about when a day ends. The answers are compared again with it.

## Risks
- **A visit in the wrong part of the list near midnight.** The new tests compare the list with a plain calculation in PHP, visit by visit, in every zone offset and at every hour of a day.
- **A zone outside UTC-12 to UTC+14.** None exists today in the time zone database. A test goes through PHP's list of zones and fails if one appears.
- **Tests that pass with the old code too.** The answers do not change, so most of them will. Each one is seen failing by moving a limit by one day on purpose, after checking that the file did change.
- **SQLite and PostgreSQL plan the query differently.** The suite runs on both, and the query plan is read on the 1,000,000 visits.

## Steps
1. **API: tests for zones and the change of day.** Written before the change and run on the old code, where they pass except the ones for criteria 3 and 4. Files: `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php`. Criteria: 1, 2, 3, 4.
2. **API: the query.** `upcoming()` reads zones only for visits dated between the two limits, the page of upcoming visits starts at the first limit, and `handle()` reads the clock once and passes it on. Files: `apps/api/app/Actions/ListVisits.php`. Criteria: 1, 2, 3, 4.
3. **See the tests fail.** Move each limit by one day, one at a time, and record which test catches it. Files: `docs/evidence/105/tests-seen-failing.md`. Criteria: 2.
4. **Compare with the saved reference.** Build the final code in the benchmark copy and compare: 1,079 answers at 18:00 UTC, 617 lists at 06:30 UTC and 32 answers while visits change. Measure again if the final code differs from the measured one. Files: `docs/evidence/105/api.md`. Criteria: 1, 5.
5. **Checks.** The suite on SQLite and on PostgreSQL, and `scripts/gate.sh`. Files: `docs/evidence/105/api.md`. Criteria: 1, 2, 3, 4, 5.

## Files to touch
- `apps/api/app/Actions/ListVisits.php`: the query and one instant per request. About 40 lines.
- `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php` (new): the tests below.
- `docs/evidence/105/api.md`, `docs/evidence/105/tests-seen-failing.md` (new): what was run and what it answered.

## Tests to write
- `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php`, every hour: properties from UTC-12 to UTC+14, visits from three days before to three days after, in every status, for a customer and a pro. At each hour of a day the list equals the plain calculation (criteria 1, 2).
- `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php`, the change of day: at 23:59:59 in the property's zone the visit is upcoming, and one second later it is with the rest. In Mexico City, Kiritimati and UTC-12, and in New York on the two days when clocks change (criterion 2).
- `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php`, pages: a page that ends inside the days near today repeats and skips nothing (criterion 1).
- `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php`, midnight during a request: the clock moves between two queries, and each visit is listed once. Fails on the old code (criterion 3).
- `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php`, what it reads: with many past and future visits, only the properties of visits near today are read for their zone. Fails on the old code (criterion 4).

## Acceptance criteria
| Criterion | Steps | Tests |
| --- | --- | --- |
| 1 | 1, 2, 4, 5 | `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php`, `apps/api/tests/Feature/Visits/ListVisitsTest.php` |
| 2 | 1, 2, 3, 5 | `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php` |
| 3 | 1, 2, 5 | `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php` |
| 4 | 1, 2, 5 | `apps/api/tests/Feature/Visits/ListVisitsZonesTest.php` |
| 5 | 4, 5 | The comparison in `docs/evidence/105/api.md` |

## Analytics events
- None. Reading a list writes no event.

## Out of scope
- A cache or a new index for the list.
- Persistent connections and Octane (#106).
- A visit that changes part between two pages, when midnight passes while a person scrolls. It happens today and does not change.
