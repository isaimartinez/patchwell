-- The scheduling assistant's metric (docs/system-design.md, section 2): the share of the
-- customer's schedule changes completed without a person.
--
-- Of the visits where, in [:from, :to), the assistant prepared a change (Change Draft Created) or
-- handed the chat to a person (Person Requested with via = assistant), the share whose change the
-- customer confirmed (Change Draft Confirmed) with no person requested on any channel in the same
-- period. Split by brand.
--
-- Known gap: a conversation that ends with no draft and no handoff is not counted, because
-- sending a message writes no event. A draft confirmed after :to counts as not completed.
--
-- `properties->>'visit_id'` reads the JSON on both SQLite (3.38 or later) and PostgreSQL.
WITH reached AS (
    SELECT DISTINCT properties->>'visit_id' AS visit_id, brand
    FROM analytics_events
    WHERE occurred_at >= :from AND occurred_at < :to
      AND (name = 'Change Draft Created'
           OR (name = 'Person Requested' AND properties->>'via' = 'assistant'))
),
confirmed AS (
    SELECT DISTINCT properties->>'visit_id' AS visit_id
    FROM analytics_events
    WHERE name = 'Change Draft Confirmed' AND occurred_at >= :from AND occurred_at < :to
),
person AS (
    SELECT DISTINCT properties->>'visit_id' AS visit_id
    FROM analytics_events
    WHERE name = 'Person Requested' AND occurred_at >= :from AND occurred_at < :to
)
SELECT
    reached.brand,
    COUNT(*) AS visits,
    SUM(CASE WHEN confirmed.visit_id IS NOT NULL AND person.visit_id IS NULL THEN 1 ELSE 0 END) AS completed_without_person,
    ROUND(1.0 * SUM(CASE WHEN confirmed.visit_id IS NOT NULL AND person.visit_id IS NULL THEN 1 ELSE 0 END) / COUNT(*), 3) AS share
FROM reached
LEFT JOIN confirmed ON confirmed.visit_id = reached.visit_id
LEFT JOIN person ON person.visit_id = reached.visit_id
GROUP BY reached.brand
ORDER BY reached.brand;
