-- The reschedule handshake's metric and guardrail (docs/system-design.md, section 2), by brand.
-- Two queries: the metric first, then the guardrail. Written for PostgreSQL, where the live demo
-- and production run: it needs date arithmetic, LATERAL joins and a median (percentile_cont),
-- which SQLite lacks. Parameters: today (a date), and the period [from, to) as timestamps in UTC.
-- Every event carries the brand it belongs to (section 12), so nothing joins users. Demo numbers
-- come from the seed (the history in DemoSeeder) and say so.

-- 1. The metric: of the visits a pro tried to move, the share completed within 7 days of the
-- original date, split in two (moves inside the window and proposals) and with the total.
--
-- A visit counts once, in the half of its first attempt by a pro: a move inside the window (Visit
-- Moved with initiated_by = pro) or a proposal (Reschedule Proposed). A customer picking an offered
-- date also writes Visit Moved, with initiated_by = customer, which is not an attempt. The original
-- date is the original_date of that first event, and the visit counts in the period that holds it.
-- Completed in time: a Visit Completed with completed_date no later than original_date + 7. Visits
-- whose original date is less than 7 days before today are left out, since their result is not
-- known yet.
WITH first_attempts AS (
    SELECT DISTINCT ON (properties->>'visit_id')
        properties->>'visit_id' AS visit_id,
        brand,
        CASE WHEN name = 'Visit Moved' THEN 'moves_inside_window' ELSE 'proposals' END AS half,
        CAST(properties->>'original_date' AS date) AS original_date,
        occurred_at
    FROM analytics_events
    WHERE name = 'Reschedule Proposed'
       OR (name = 'Visit Moved' AND properties->>'initiated_by' = 'pro' AND properties->>'inside_window' = 'true')
    ORDER BY properties->>'visit_id', occurred_at, id
),
counted AS (
    SELECT
        first_attempts.brand,
        first_attempts.half,
        EXISTS (
            SELECT 1
            FROM analytics_events completed
            WHERE completed.name = 'Visit Completed'
              AND completed.properties->>'visit_id' = first_attempts.visit_id
              AND CAST(completed.properties->>'completed_date' AS date) <= first_attempts.original_date + 7
        ) AS in_time
    FROM first_attempts
    WHERE first_attempts.occurred_at >= :from AND first_attempts.occurred_at < :to
      AND first_attempts.original_date <= CAST(:today AS date) - 7
)
SELECT
    brand,
    COALESCE(half, 'total') AS half,
    COUNT(*) AS visits,
    SUM(CASE WHEN in_time THEN 1 ELSE 0 END) AS completed_in_time,
    ROUND(1.0 * SUM(CASE WHEN in_time THEN 1 ELSE 0 END) / COUNT(*), 3) AS share
FROM counted
GROUP BY brand, ROLLUP (half)
ORDER BY brand, GROUPING(half), half;

-- 2. The guardrail: the median hours from a proposal to a confirmed date, and the share still
-- unresolved, of the proposals made in the period.
--
-- Events name the visit, not the proposal. A visit has at most one open proposal, so a proposal
-- is closed by the first Accepted, Declined, Expired or Withdrawn event of its visit after it. It
-- is confirmed when that is Reschedule Accepted, or at the first Visit Assigned of its visit after
-- its Reschedule Declined or Reschedule Expired: another pro took the visit. Withdrawn proposals
-- are left out, since the pro kept the date. The rest are unresolved, open ones too.
WITH proposed AS (
    SELECT id, properties->>'visit_id' AS visit_id, brand, occurred_at
    FROM analytics_events
    WHERE name = 'Reschedule Proposed' AND occurred_at >= :from AND occurred_at < :to
),
closed AS (
    SELECT proposed.*, closing.id AS closing_id, closing.name AS closed_by, closing.occurred_at AS closed_at
    FROM proposed
    LEFT JOIN LATERAL (
        SELECT event.id, event.name, event.occurred_at
        FROM analytics_events event
        WHERE event.name IN ('Reschedule Accepted', 'Reschedule Declined', 'Reschedule Expired', 'Reschedule Withdrawn')
          AND event.properties->>'visit_id' = proposed.visit_id
          AND (event.occurred_at, event.id) > (proposed.occurred_at, proposed.id)
        ORDER BY event.occurred_at, event.id
        LIMIT 1
    ) closing ON true
),
resolved AS (
    SELECT
        closed.brand,
        closed.occurred_at,
        CASE WHEN closed.closed_by = 'Reschedule Accepted' THEN closed.closed_at ELSE assigned.occurred_at END AS confirmed_at
    FROM closed
    LEFT JOIN LATERAL (
        SELECT event.occurred_at
        FROM analytics_events event
        WHERE closed.closed_by IN ('Reschedule Declined', 'Reschedule Expired')
          AND event.name = 'Visit Assigned'
          AND event.properties->>'visit_id' = closed.visit_id
          AND (event.occurred_at, event.id) > (closed.closed_at, closed.closing_id)
        ORDER BY event.occurred_at, event.id
        LIMIT 1
    ) assigned ON true
    WHERE closed.closed_by IS DISTINCT FROM 'Reschedule Withdrawn'
)
SELECT
    brand,
    COUNT(*) AS proposals,
    COUNT(confirmed_at) AS confirmed,
    COUNT(*) - COUNT(confirmed_at) AS unresolved,
    ROUND(1.0 * (COUNT(*) - COUNT(confirmed_at)) / COUNT(*), 3) AS unresolved_share,
    ROUND(CAST(percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM confirmed_at - occurred_at) / 3600) AS numeric), 1) AS median_hours_to_confirmed
FROM resolved
GROUP BY brand
ORDER BY brand;
