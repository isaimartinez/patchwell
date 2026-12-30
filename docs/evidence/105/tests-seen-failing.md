# #105: tests seen failing

`apps/api/tests/Feature/Visits/ListVisitsZonesTest.php`, 10 cases, from `apps/api` on 2026-12-30:

    vendor/bin/pest tests/Feature/Visits/ListVisitsZonesTest.php

## On the old code

8 of 10 pass, because the answers do not change. The two that fail are the ones for criteria 3 and 4:

| Test | Failure |
| --- | --- |
| lists each visit once when midnight passes while it answers | The same visit twice: once as upcoming, once with the rest |
| reads the zones of the visits close to today only | `America/Mexico_City`, `Asia/Tokyo` and `Europe/Paris`; only the first was expected |

## On the new code, broken on purpose

Each change was made alone, in a copy of `apps/api`, and `diff` confirmed one changed line before the run.

| Change in `ListVisits` | Passed | What caught it |
| --- | --- | --- |
| UTC-12 limit one day later | 3 of 10 | Every zone and hour, the end of the day in four of five cases, pages, zones read |
| UTC-12 limit one day earlier | 9 of 10 | Zones read. The answers do not change, the list only reads more |
| UTC+14 limit one day earlier | 3 of 10 | Every zone and hour, the end of the day in four of five cases, pages, zones read |
| UTC+14 limit one day later | 9 of 10 | Zones read, for the same reason |
| Today counts as over in the property's zone | 4 of 10 | Every zone and hour, the end of the day in four of five cases, pages |
| UTC instead of the property's zone | 3 of 10 | Every zone and hour, the end of the day in all five cases, pages |

In the first run, "one day earlier" passed all 10: the test had a visit two days before the limit. It now has one the day before.
