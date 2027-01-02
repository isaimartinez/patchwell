-- Who asks for what. Each list is chosen by a hash, so it is varied and the same every time.
\o /b/data/customers.tsv
SELECT id||'|bench-token-'||id, '/api/v1/visits' FROM users WHERE role='customer' ORDER BY md5(id::text) LIMIT 1200;
\o /b/data/pros.tsv
SELECT id||'|bench-token-'||id, '/api/v1/visits' FROM users WHERE role='pro' AND id<=50990 ORDER BY md5(id::text);
\o /b/data/busiest.tsv
SELECT pro_id||'|bench-token-'||pro_id, '/api/v1/visits' FROM visits WHERE pro_id IS NOT NULL GROUP BY pro_id HAVING count(*)>4000;
-- the answers to compare
\o /b/data/people.tsv
SELECT 'cust', id FROM (SELECT id FROM users WHERE role='customer' ORDER BY md5('a'||id) LIMIT 120) s;
SELECT 'pro', id FROM (SELECT id FROM users WHERE role='pro' AND id<=50990 ORDER BY md5('a'||id) LIMIT 90) s;
SELECT 'busiest', pro_id FROM (SELECT pro_id FROM visits WHERE pro_id IS NOT NULL GROUP BY 1 ORDER BY count(*) DESC LIMIT 10) s;
SELECT 'twozones', v.customer_id FROM visits v JOIN properties p ON p.id=v.property_id WHERE scheduled_date BETWEEN '2026-12-29' AND '2026-12-31' GROUP BY 2 HAVING count(DISTINCT timezone)>1 ORDER BY 2 LIMIT 15;
SELECT DISTINCT ON (v.status, p.status, v.scheduled_date>='2026-12-30') 'state', v.customer_id FROM visits v JOIN reschedule_proposals p ON p.visit_id=v.id WHERE v.scheduled_date BETWEEN '2026-12-20' AND '2027-01-20' ORDER BY v.status, p.status, v.scheduled_date>='2026-12-30', md5(v.id);
SELECT DISTINCT ON (v.status, p.status, v.scheduled_date>='2026-12-30') 'state', v.pro_id FROM visits v JOIN reschedule_proposals p ON p.visit_id=v.id WHERE v.pro_id IS NOT NULL AND v.scheduled_date BETWEEN '2026-12-20' AND '2027-01-20' ORDER BY v.status, p.status, v.scheduled_date>='2026-12-30', md5(v.id);
SELECT 'assigned', v.customer_id FROM visits v JOIN reschedule_proposals p ON p.visit_id=v.id WHERE v.status='scheduled' AND v.scheduled_date>'2027-01-03' AND p.status IN ('declined','expired') AND p.pro_id<>v.pro_id ORDER BY 2;
SELECT 'empty', id FROM users WHERE id>50995;
\o /b/data/visits.tsv
SELECT id, customer_id, pro_id FROM visits WHERE pro_id IS NOT NULL AND scheduled_date>'2026-12-20' ORDER BY md5(id) LIMIT 60;
-- the visits that change
\o /b/data/changes.tsv
SELECT (ARRAY['late','accept','withdraw'])[n], id, customer_id, pro_id, pid, (SELECT 'po_'||o.id FROM proposal_options o WHERE proposal_id=pid ORDER BY id LIMIT 1)
FROM (SELECT v.id, v.customer_id, v.pro_id, p.id pid, row_number() OVER (ORDER BY md5(p.id)) n FROM visits v JOIN reschedule_proposals p ON p.visit_id=v.id WHERE p.status='pending' AND v.status='scheduled') s WHERE n<=3 ORDER BY n;
SELECT 'move', v.id, v.customer_id, v.pro_id FROM visits v WHERE v.status='scheduled' AND scheduled_date='2027-01-06' AND NOT EXISTS (SELECT 1 FROM reschedule_proposals p WHERE p.visit_id=v.id) ORDER BY md5(v.id) LIMIT 1;
SELECT 'cutoff', v.id, v.customer_id, v.pro_id FROM visits v JOIN properties p ON p.id=v.property_id WHERE v.status='scheduled' AND scheduled_date='2027-01-01' AND timezone='America/Mexico_City' AND NOT EXISTS (SELECT 1 FROM reschedule_proposals p WHERE p.visit_id=v.id) ORDER BY md5(v.id) LIMIT 1;
\o
