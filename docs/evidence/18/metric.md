# The metric and the guardrail on the seed, #18 PR C

Branch `feat/18-app-and-metric` at `25f9688`, run on Sun Dec 20 23:06 UTC 2026, on a local PostgreSQL 15.12 seeded with `migrate:fresh --seed`. The queries are [`docs/metrics/reschedule-handshake.sql`](../../metrics/reschedule-handshake.sql), run as they are:

    psql -d patchwell_race_t18 -v today="'2026-12-20'" -v from="'2026-11-01 00:00:00'" -v to="'2026-12-21 00:00:00'" \
      -f docs/metrics/reschedule-handshake.sql

The numbers are the seed's, not a real market's. Each brand's second customer (Patchwell: Riley, Quillmoor: Sasha) has nine past visits with backdated events, built so every case in section 2 of the design appears once.

## The metric

Of the visits a pro tried to move, the share completed within 7 days of the original date, split by the visit's first attempt.

       brand   |        half         | visits | completed_in_time | share
    -----------+---------------------+--------+-------------------+-------
     patchwell | moves_inside_window |      3 |                 2 | 0.667
     patchwell | proposals           |      5 |                 3 | 0.600
     patchwell | total               |      8 |                 5 | 0.625
     quillmoor | moves_inside_window |      3 |                 2 | 0.667
     quillmoor | proposals           |      5 |                 3 | 0.600
     quillmoor | total               |      8 |                 5 | 0.625

## The guardrail

Per proposal made in the period: the median hours from the proposal to a confirmed date, and the share still unresolved. Withdrawn proposals are left out.

       brand   | proposals | confirmed | unresolved | unresolved_share | median_hours_to_confirmed
    -----------+-----------+-----------+------------+------------------+---------------------------
     patchwell |         6 |         4 |          2 |            0.333 |                       4.0
     quillmoor |         6 |         4 |          2 |            0.333 |                       4.0

## Checked by hand against the seeded history

Days count back from the seed's day. Each brand has the same nine visits.

| Original day | What happened | Half | Counted | In time |
| --- | --- | --- | --- | --- |
| -20 | The pro moves it inside the window to -19, completed | moves | yes | yes |
| -7 | The pro moves it to -6, then it is cancelled | moves | yes | no |
| -19 | The pro moves it to -18, then offers dates two days later; accepted after 1 h for -17, completed | moves (first attempt) | yes | yes |
| -3 | The pro moves it to -2, completed | moves | no: less than 7 days ago | |
| -25 | A proposal accepted after 3 h for -18 (the 7-day line), completed | proposals | yes | yes |
| -14 | A proposal expires after 24 h; the spare pro takes it 27 h after the proposal, completed | proposals | yes | yes |
| -12 | A proposal declined after 2 h, never taken, cancelled | proposals | yes | no |
| -30 | A proposal withdrawn; the pro keeps the date, completed | proposals | yes | yes |
| -28 | A proposal accepted after 5 h for -19 (9 days late), completed | proposals | yes | no |

- Metric: moves 2 of 3, proposals 3 of 5, total 5 of 8. These match the query.
- Guardrail: six proposals not withdrawn. Five are in the history (-25, -14, -12, the one on -19, and -28), and the sixth is the live one each reset creates (Morgan's on Patchwell, Rowan's on Quillmoor). Four were confirmed, after 1, 3, 5 and 27 hours, so the median is 4.0. Two are unresolved: the declined one nobody took, and the live one. This matches the query.

`tests/Race/HandshakeMetricTest.php` checks the same numbers on PostgreSQL with the clock frozen. It also checks two more cases. Four days later, the -3 visit counts: moves 3 in time of 4, total 6 of 9. With a later `from`, a visit whose first attempt is before it is left out, even when its proposal falls inside the period.
