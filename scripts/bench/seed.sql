-- 1,000,000 visits of 50,000 customers and 1,000 pros, all invented. Every token is
-- `<id>|bench-token-<id>`. It empties the tables first: run it only on the benchmark's database.
\set ON_ERROR_STOP on
TRUNCATE users,properties,visits,pro_days,reschedule_proposals,proposal_options,notifications,personal_access_tokens,features,cache CASCADE;
SELECT setseed(0.42);
SET synchronous_commit=off; SET work_mem='256MB'; SET maintenance_work_mem='512MB';
-- 50,000 customers (1..50000), 1,000 pros (50001..51000). idx%30 = zone (6) x brand (5 slots, 1 is quillmoor)
CREATE TEMP TABLE zones(z int, tz text);
INSERT INTO zones VALUES (0,'America/Mexico_City'),(1,'America/New_York'),(2,'America/Chicago'),(3,'America/Denver'),(4,'America/Los_Angeles'),(5,'America/Phoenix');
INSERT INTO users(id,name,email,password,role,brand,created_at,updated_at)
SELECT i, (ARRAY['Alex','Bea','Cam','Dee','Eli','Fran','Gus','Hana','Ira','Jo','Kit','Lou'])[1+i%12]||' '||(ARRAY['Stone','Field','Brook','Hill','Woods','Marsh','Lake'])[1+i%7]||i,
 'u'||i||'@bench.test','x', CASE WHEN i<=50000 THEN 'customer' ELSE 'pro' END,
 CASE WHEN (((i-1)%50000)/6)%5=4 THEN 'quillmoor' ELSE 'patchwell' END, '2024-12-01','2024-12-01'
FROM generate_series(1,51000) i;
-- one home each; 10% have a second one, in another zone
INSERT INTO properties(id,customer_id,timezone,created_at,updated_at)
SELECT i,i,z.tz,'2024-12-01','2024-12-01' FROM generate_series(1,50000) i JOIN zones z ON z.z=(i-1)%6;
INSERT INTO properties(id,customer_id,timezone,created_at,updated_at)
SELECT 50000+i/10,i,z.tz,'2025-06-01','2025-06-01' FROM generate_series(10,50000,10) i JOIN zones z ON z.z=(i)%6;
CREATE TEMP TABLE base AS
SELECT i, CASE WHEN r1<0.35 THEN floor(5000*r2)::int+1 ELSE floor(50000*r2)::int+1 END c,
  least(floor(33*power(r3,1.8))::int,32) k, r4,r5,r6,r7,
  (date '2026-12-30' - 730 + floor(790.0*i/1000000)::int + floor(r8*5)::int - 2) d
FROM (SELECT i,random() r1,random() r2,random() r3,random() r4,random() r5,random() r6,random() r7,random() r8 FROM generate_series(1,1000000) i) s;
CREATE TEMP TABLE v AS
SELECT i,c, 50001+((c-1)%30)+30*k AS pro,
 CASE WHEN c%10=0 AND r7<0.3 THEN 50000+c/10 ELSE c END prop, d,
 CASE WHEN d<date '2026-12-30' THEN CASE WHEN r4<0.92 THEN 'completed' WHEN r4<0.98 THEN 'cancelled' ELSE 'scheduled' END
      ELSE CASE WHEN r4<0.94 THEN 'scheduled' WHEN r4<0.97 THEN 'needs_pro' ELSE 'cancelled' END END status,
 floor(r5*4)::int w, r6<0.10 AS moved, r7, r5
FROM base;
INSERT INTO visits(id,customer_id,pro_id,property_id,status,service,original_date,scheduled_date,window_start,window_end,last_move,version,completed_at,created_at,updated_at,brand,pro_tried_at,refused_dates)
SELECT '01k'||lpad(to_hex(i),9,'0')||substr(md5('v'||i),1,14), c, CASE WHEN status='needs_pro' THEN NULL ELSE pro END, prop, status,
 (ARRAY['Lawn mowing','Hedge trimming','Leaf cleanup','Aeration'])[1+i%4], CASE WHEN moved THEN d-1 ELSE d END, d, CASE WHEN moved THEN d-1 ELSE d END, d+w,
 CASE WHEN moved THEN json_build_object('from',to_char(d-1,'YYYY-MM-DD'),'to',to_char(d,'YYYY-MM-DD'),'by',CASE WHEN i%2=0 THEN 'pro' ELSE 'customer' END,'reason',CASE WHEN i%2=0 THEN 'weather' END,'note',CASE WHEN i%6=0 THEN 'Rain all day — sorry “folks”' END,'inside_window',true,'picked_offer',false,'at',to_char(d-3,'YYYY-MM-DD')||'T15:00:00Z') END,
 1, CASE WHEN status='completed' THEN d + time '20:00' + (r5*interval '8 hours') END, d-20, d-20,
 u.brand, CASE WHEN moved AND i%2=0 THEN (d-3)::timestamp END, CASE WHEN i%50=0 THEN json_build_array(to_char(d+2,'YYYY-MM-DD')) END
FROM v JOIN users u ON u.id=v.c ORDER BY i;
-- every pro publishes every day; `booked` matches the real visits
INSERT INTO pro_days(id,pro_id,date,capacity,booked,created_at,updated_at)
SELECT '01j'||lpad(to_hex((p.id-50000)*4096+(dd::date-date '2024-11-01')),9,'0')||substr(md5(p.id||dd::text),1,14), p.id, dd::date,
 greatest(3,coalesce(b.n,0)+(p.id%3)), coalesce(b.n,0),'2024-12-01','2024-12-01'
FROM users p CROSS JOIN generate_series(date '2024-11-01',date '2027-03-31',interval '1 day') dd
LEFT JOIN (SELECT pro_id,scheduled_date,count(*)::int n FROM visits WHERE status='scheduled' GROUP BY 1,2) b ON b.pro_id=p.id AND b.scheduled_date=dd::date
WHERE p.role='pro';
-- proposals on 1 visit in 12, a second one on 1 in 36
CREATE TEMP TABLE pr AS
SELECT i*4+n pid, i, n, v.d, v.status vs, v.c,
 CASE WHEN n=2 AND i%72=0 THEN 50001+((v.pro-50001+30)%990) ELSE v.pro END pro,
 CASE WHEN n=1 AND i%36=0 THEN 'withdrawn'
  WHEN v.status='needs_pro' THEN CASE WHEN i%24=0 THEN 'declined' ELSE 'expired' END
  WHEN v.status='scheduled' AND v.d>=date '2027-01-02' THEN (ARRAY['pending','withdrawn','pending','accepted'])[1+(i/12)%4]
  ELSE (ARRAY['accepted','declined','expired','withdrawn'])[1+(i/12)%4] END st
FROM v JOIN generate_series(1,2) n ON (n=1 OR i%36=0) WHERE i%12=0;
INSERT INTO reschedule_proposals(id,visit_id,pro_id,missed_date,reason,note,status,accepted_date,expires_at,closed_at,created_at,updated_at)
SELECT '01k'||lpad(to_hex(pid),9,'0')||substr(md5('p'||pid),1,14), '01k'||lpad(to_hex(i),9,'0')||substr(md5('v'||i),1,14),
 CASE WHEN st='pending' THEN x.pro ELSE pr.pro END, CASE WHEN st='accepted' THEN d-2 ELSE d END,
 (ARRAY['weather','equipment','health','running_behind','no_access','other'])[1+(pid%6)], CASE WHEN pid%3=0 THEN 'Mower in the shop, back soon.' END, st,
 CASE WHEN st='accepted' THEN d END,
 CASE WHEN st='pending' THEN timestamp '2026-12-30 18:00'+((1+pid%22)||' hours')::interval ELSE d-2+time '15:00' END,
 CASE WHEN st<>'pending' THEN d-3+time '12:00' END,
 CASE WHEN st='pending' THEN timestamp '2026-12-30 16:00' ELSE d-3+time '09:00' END, d-3
FROM pr JOIN (SELECT i xi, pro FROM v) x ON x.xi=pr.i;
INSERT INTO proposal_options(id,proposal_id,pro_day_id)
SELECT '01m'||lpad(to_hex(('x'||substr(p.id,4,9))::bit(36)::bigint*4+n),9,'0')||substr(md5(p.id||n),1,14), p.id, pd.id
FROM reschedule_proposals p CROSS JOIN generate_series(1,2) n JOIN pro_days pd ON pd.pro_id=p.pro_id AND pd.date=p.missed_date+n+1;
INSERT INTO notifications(id,type,notifiable_type,notifiable_id,data,created_at,updated_at)
SELECT md5('n'||i)::uuid,'App\Notifications\VisitNotice','App\Models\User', CASE WHEN i%4=0 THEN c ELSE pro END,
 json_build_object('code',CASE WHEN i%4=0 THEN 'moved_by_pro' ELSE 'customer_picked' END,'title','Your visit moved to '||to_char(d,'FMDay, FMMonth FMDD'),'body','It’s still inside your window. Bad weather.','visit_id','01k'||lpad(to_hex(i),9,'0')||substr(md5('v'||i),1,14))::text,
 least(d-3+time '10:00'+(i%600)*interval '1 second', timestamp '2026-12-30 17:00'), least(d-3+time '10:00',timestamp '2026-12-30 17:00')
FROM v WHERE i%2=0;
INSERT INTO personal_access_tokens(id,tokenable_type,tokenable_id,name,token,abilities,created_at,updated_at)
SELECT id,'App\Models\User',id,'bench',encode(sha256(('bench-token-'||id)::bytea),'hex'),'["*"]','2026-12-20','2026-12-20' FROM users;
INSERT INTO features(name,scope,value,created_at,updated_at)
SELECT f,'App\Models\User|'||u.id,'true','2026-12-01','2026-12-01' FROM users u CROSS JOIN LATERAL unnest(CASE WHEN u.role='pro' THEN ARRAY['pro-move','reschedule-handshake'] ELSE ARRAY['customer-move'] END) f;
SELECT setval(pg_get_serial_sequence(t,'id'),1000000) FROM unnest(ARRAY['users','properties','personal_access_tokens','features']) t;
-- two tokens that no longer work
INSERT INTO personal_access_tokens(id,tokenable_type,tokenable_id,name,token,abilities,created_at,updated_at,expires_at) VALUES
 (900001,'App\Models\User',5,'old',encode(sha256('old'),'hex'),'["*"]','2026-10-01','2026-10-01',NULL),
 (900002,'App\Models\User',5,'old2',encode(sha256('old2'),'hex'),'["*"]','2026-12-20','2026-12-20','2026-12-25');
-- a few visits whose pro changed after the first one was released
UPDATE reschedule_proposals p SET status=CASE WHEN s.n%2=0 THEN 'declined' ELSE 'expired' END, pro_id=50001+((s.pro_id-50001+30)%990)
FROM (SELECT DISTINCT ON (v.customer_id) p.id, v.pro_id, row_number() OVER () n FROM visits v JOIN reschedule_proposals p ON p.visit_id=v.id
 WHERE v.status='scheduled' AND v.scheduled_date>'2027-01-03' AND p.status='withdrawn' AND NOT EXISTS (SELECT 1 FROM reschedule_proposals o WHERE o.visit_id=v.id AND o.id<>p.id)
 ORDER BY v.customer_id, p.id LIMIT 12) s WHERE s.id=p.id;
DELETE FROM proposal_options o USING reschedule_proposals p, pro_days d WHERE p.id=o.proposal_id AND d.id=o.pro_day_id AND d.pro_id<>p.pro_id;
-- an open proposal holds its days
UPDATE pro_days d SET booked=booked+n, capacity=greatest(capacity,booked+n)
FROM (SELECT o.pro_day_id, count(*)::int n FROM proposal_options o JOIN reschedule_proposals p ON p.id=o.proposal_id WHERE p.status='pending' GROUP BY 1) h WHERE h.pro_day_id=d.id;
VACUUM ANALYZE;
SELECT relname,n_live_tup FROM pg_stat_user_tables WHERE n_live_tup>0 ORDER BY 2 DESC;
SELECT status,scheduled_date>='2026-12-30' up,count(*) FROM visits GROUP BY 1,2 ORDER BY 1,2;
SELECT kind,count(*) people,min(n),percentile_disc(0.5) within group(order by n) p50,percentile_disc(0.99) within group(order by n) p99,max(n) FROM (SELECT 'customer' kind,customer_id,count(*) n FROM visits GROUP BY 2 UNION ALL SELECT 'pro',pro_id,count(*) FROM visits WHERE pro_id IS NOT NULL GROUP BY 2) s GROUP BY 1;
SELECT status,count(*) FROM reschedule_proposals GROUP BY 1;
SELECT pg_size_pretty(pg_database_size(current_database()));
