#!/bin/bash
# What an option leaves from one request to the next, how many connections it holds, and how it
# comes back from the nightly reset and from a restart of PostgreSQL. Needs run.sh build data lists.
#   scripts/bench/leaks-test.sh                       everything, for the three options
#   scripts/bench/leaks-test.sh between persistent    one part, one option
# Parts: between, memory, connections, roles, limit, reset, restart.
. "$(dirname "$0")/lib.sh"
part=${1:-all}
only=${2:-query persistent octane}
bad=0
visit=$(sed -n 1p "$work/data/visits.tsv" | cut -f1)
mover=$(sed -n 4p "$work/data/changes.tsv" | cut -f3) # a customer with a visit that can move

get() { curl -s -m 30 -H 'Accept: application/json' ${2:+-H "Authorization: Bearer $2|bench-token-$2"} "http://127.0.0.1:$port/api/v1/$1"; }
code() { curl -s -m 30 -o /dev/null -w '%{http_code}' -H 'Accept: application/json' ${2:+-H "Authorization: Bearer $2|bench-token-$2"} "http://127.0.0.1:$port/api/v1/$1"; }
state() { get bench/state "$2" | jq -c "$1"; }
one_worker() { start "$1" -e BENCH_PROBE=1 -e FRANKENPHP_CONFIG='num_threads 1' -e OCTANE_WORKERS=1 -e OCTANE_MAX_REQUESTS=100000; }
load() { docker cp -q "$here/load.js" pwbench-load:/b/ && docker exec pwbench-load node /b/load.js "/b/data/${LIST:-mixed}.tsv" "$@"; }
statuses() { jq -r '[.not200[][1]|tostring]|group_by(.)|map("\(length) x \(.[0])")|join(", ")|if .=="" then "none" else . end'; }

# Each check succeeds when nothing was left. They all run on one worker, so requests share it.
person() { [ "$(state .user 1) $(state .user 2) $(state .user) $(code visits)" = '1 2 null 401' ]; }
token() {
  local before after
  before=$(code visits 3)
  q -c "update personal_access_tokens set token=reverse(token) where id=3"
  after=$(code visits 3)
  q -c "update personal_access_tokens set token=reverse(token) where id=3"
  [ "$before $after" = '200 401' ]
}
flag() {
  local can='[.data[].allowed_actions[]]|index("change_date")!=null' row="scope='App\\Models\\User|$mover' and name='customer-move'" before after
  before=$(get visits "$mover" | jq "$can")
  q -c "update features set value='false' where $row"
  after=$(get visits "$mover" | jq "$can")
  q -c "update features set value='true' where $row"
  [ "$before $after" = 'true false' ]
}
clock() {
  local app real
  for _ in 1 2; do
    sleep 1.1
    app=$(state .now) real=$(docker exec pwbench-app date +%s)
    [ $((real - app)) -ge -1 ] && [ $((real - app)) -le 1 ] || return 1
  done
}
transaction() { # nothing open, nothing locked, nothing changed, and what comes next is written
  local open service
  open=$(q -c "select count(*) from pg_stat_activity where state like 'idle in transaction%' and pid<>pg_backend_pid()")
  service=$(q -c "select count(*) from visits where id='$visit' and service='Cut'")
  q -c "set lock_timeout='500ms'" -c "update visits set service=service where id='$visit'" 2>/dev/null || return 1
  q -c 'update personal_access_tokens set last_used_at=null where id=4'
  code visits 4 >/dev/null
  [ "$open $service $(state .in_transaction) $(q -c 'select last_used_at is not null from personal_access_tokens where id=4')" = '0 0 false t' ]
}
settings() { [ "$(state .settings)" = "$first_settings" ]; }
locks() { [ "$(state .advisory_locks)" = 0 ]; }

say() { # say <option> <check> <expected: clean or left> <result>
  local got=left; [ "$4" = 0 ] && got=clean
  printf '%-11s %-34s %s\n' "$1" "$2" "$got"
  [ "$3" = "$got" ] || { echo "  UNEXPECTED: $3"; bad=1; }
}

between() {
  local option=$1 how first
  one_worker "$option" || exit 1
  first_settings=$(state .settings) first=$(state .backend)
  echo "$option: requests served by the same application: $(state .served), same connection: $([ "$first" = "$(state .backend)" ] && echo yes || echo no)"
  for check in person token flag settings locks transaction; do $check; say "$option" "$check" clean $?; done
  for how in exception exit memory time; do
    code "bench/cut/$visit/$how" >/dev/null
    transaction; say "$option" "transaction, cut by $how" clean $?
  done
  settings; say "$option" 'settings, after all that' clean $?
  NOW='' one_worker "$option" || exit 1
  clock; say "$option" clock clean $?
  # The same checks after a leak on purpose, each on a new worker.
  leak() {
    NOW=${3-2026-12-30T18:00:00Z} one_worker "$option" || exit 1
    first_settings=$(state .settings)
    code "bench/leak/$2" >/dev/null
    local expected=clean
    case $option-$1 in octane-* | persistent-settings | persistent-locks) expected=left ;; esac
    $1; say "$option" "$1, leaked on purpose" "$expected" $?
    docker rm -f pwbench-app >/dev/null
    q -c "update visits set service=(select service from visits where id<>'$visit' limit 1) where id='$visit' and service='Cut'"
  }
  leak person 'person?with=9%7Cbench-token-9'
  leak token 'reads?with=personal_access_tokens'
  leak flag 'reads?with=features'
  leak clock clock ''
  leak transaction "transaction?with=$visit"
  leak settings setting
  leak locks lock
}

memory_() {
  local option=$1 from to
  one_worker "$option" || exit 1
  load 1 600 0 1000 >/dev/null; from="$(state .memory) $(memory)"
  load 1 600 0 9000 | jq -c '{sent, not200: (.not200|length)}'; to="$(state .memory) $(memory)"
  set -- $from $to
  echo "$option: PHP memory $(($1 / 1024)) KB after 1,000 requests and $(($3 / 1024)) KB after 10,000. The container: $2 MB and $4 MB"
  [ $(($3 - $1)) -lt 1048576 ]; say "$option" 'memory, 9,000 more requests' clean $?
  [ "$option" = octane ] || return
  printf '1|bench-token-1\t/api/v1/bench/leak/memory\n' >"$work/data/leak.tsv"; docker cp -q "$work/data/leak.tsv" pwbench-load:/b/data/
  from=$(state .memory); LIST=leak load 1 600 0 9000 >/dev/null; to=$(state .memory)
  [ $((to - from)) -lt 1048576 ]; say "$option" 'memory, leaked on purpose' left $?
}

# The most connections of the application seen in <seconds>, ten looks a second.
most() {
  docker exec pwbench-pg sh -c "yes \"select count(*) from pg_stat_activity where backend_type='client backend' and application_name<>'look' and pid<>pg_backend_pid(); select pg_sleep(0.1);\" | head -$(($1 * 10)) | PGAPPNAME=look psql -U patchwell -qAt postgres" | grep . | sort -n | tail -1
}
connections() {
  local option=$1 rest at look
  start "$option" || exit 1
  sleep 1; rest=$(most 2)
  for at in 8 64; do
    load $at 6 1 >"$work/connections.json" & sleep 2; look=$(most 4); wait
    echo "$option: $at at once: $look connections, not 200: $(statuses <"$work/connections.json")"
  done
  sleep 5; echo "$option: at rest $rest, 5 s after the load $(most 2)"
}

roles() { # the scheduler and the queue of the live task, with the real clock, on their own data
  DB=postgres q -c 'drop database if exists roles' -c 'create database roles template golden'
  DB=roles NOW='' start "$1" || exit 1
  docker rm -f pwbench-app pwbench-scheduler pwbench-queue >/dev/null 2>&1
  for role in scheduler queue; do DB=roles NOW='' create "pwbench-$role" "$1" $role; done
  echo "$1: the scheduler and the queue, most connections in 65 s: $(most 65)"
  docker rm -f pwbench-scheduler pwbench-queue >/dev/null
  DB=postgres q -c 'drop database roles'
}

limit() { # 8 threads and only 6 connections allowed
  local option=$1
  q -c "do \$\$ begin if not exists (select 1 from pg_roles where rolname='app') then create role app login password 'bench' connection limit 6; end if; end \$\$" \
    -c 'grant all on all tables in schema public to app' -c 'grant all on all sequences in schema public to app' -c 'grant all on schema public to app'
  ROLE=app start "$option" || exit 1
  load 8 6 1 >"$work/limit.json"
  echo "$option: 8 at once with 6 allowed: $(jq '.ms|length' "$work/limit.json") answers, not 200: $(statuses <"$work/limit.json")"
  sleep 2; load 1 4 0 >"$work/limit.json"
  echo "$option: then 1 at once: $(jq '.ms|length' "$work/limit.json") answers, not 200: $(statuses <"$work/limit.json")"
}

now() { docker exec pwbench-load date +%s%3N; }
report() { # report <from> <to>: what failed in all, and after <to>
  jq -r --argjson from "$1" --argjson to "$2" '(.not200|map(select(.[1]!=401))) as $f | ($f|map(select(.[0]>$to))) as $late |
    "  \(.ms|length) answers, \($f|length) failed (\([$f[][1]|tostring]|group_by(.)|map("\(length) x \(.[0])")|join(", ")))",
    "  it took \(($to-$from)/1000) s. After it ended, \($late|length) failed, the last one \((($late|map(.[0])|max)//$to)-$to) ms later"' "$work/break.json"
}
reset() {
  local option=$1 from to status
  DB=postgres q -c 'drop database if exists reset' -c 'create database reset template golden'
  DB=reset start "$option" -e PATCHWELL_DEMO_RESET=true || exit 1
  load 8 22 1 >"$work/break.json" & sleep 4
  from=$(now); docker exec pwbench-app php artisan patchwell:demo-reset >"$work/reset.txt" 2>&1; status=$?; to=$(now); wait
  echo "$option: the nightly reset under load, exit $status"; report "$from" "$to"
  token=$(curl -s -X POST "http://127.0.0.1:$port/api/v1/auth/token" -H 'Accept: application/json' -H 'Content-Type: application/json' -d '{"email":"morgan@patchwell.test","brand":"patchwell"}' | jq -r '.token // .data.token')
  echo "  then: 20 lists of a person of the new data: $(for _ in $(seq 20); do curl -s -o /dev/null -w '%{http_code}\n' -H 'Accept: application/json' -H "Authorization: Bearer $token" "http://127.0.0.1:$port/api/v1/visits"; done | sort | uniq -c | xargs)"
  docker rm -f pwbench-app >/dev/null; DB=postgres q -c 'drop database reset'
}
restart() {
  local option=$1 from to
  start "$option" || exit 1
  load 8 16 1 >"$work/break.json" & sleep 4
  from=$(now); docker restart pwbench-pg >/dev/null
  until docker exec pwbench-pg pg_isready -q -h 127.0.0.1 -U patchwell; do sleep 0.05; done; to=$(now); wait
  echo "$option: PostgreSQL restarted under load"; report "$from" "$to"
}

for option in $only; do
  for each in between memory connections roles limit reset restart; do
    [ "$part" = all ] || [ "$part" = "$each" ] || continue
    [ "$each" = memory ] && each=memory_
    "$each" "$option"
  done
done
docker rm -f pwbench-app >/dev/null 2>&1
[ $bad = 0 ] && echo 'every check did what it should' || echo 'SOME CHECKS DID NOT'
exit $bad
