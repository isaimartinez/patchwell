#!/bin/bash
# Repeats the measurements of docs/performance/visit-list.md.
#   scripts/bench/run.sh                     everything, in this order
#   scripts/bench/run.sh build data          only these steps: build, data, lists, compare, speed, half, tables
#   ROUNDS=2 scripts/bench/run.sh speed      fewer rounds of the speed step (5 by default)
#   scripts/bench/run.sh clean               removes the containers, the network and the images
# The last commit is what gets built. Results go to build/bench/, which git ignores.
. "$(dirname "$0")/lib.sh"
rounds=${ROUNDS:-5}
fail() { echo "FAILED: $1" >&2; exit 1; }

build() {
  local option commit context
  for option in original query; do
    context=$work/image-$option
    [ "$option" = original ] && commit=$original || commit=HEAD
    rm -rf "$context" && mkdir -p "$context"
    git -C "$root" archive "$commit" apps/api | tar -x -C "$context" || fail "no commit $commit"
    cp "$here/app/BenchServiceProvider.php" "$context/apps/api/app/Providers/"
    cp "$here/app/providers.php" "$context/apps/api/bootstrap/"
    cp "$here/app/routes.php" "$context/apps/api/routes/bench.php"
    docker build -q -t "pwbench-$option" "$context/apps/api" || fail "build of $option"
  done
  for option in persistent octane; do
    docker build -q -t "pwbench-$option" - <"$here/app/$option.Dockerfile" || fail "build of $option"
  done
}

data() {
  docker network inspect pwbench >/dev/null 2>&1 || docker network create pwbench >/dev/null
  docker rm -f pwbench-app pwbench-pg pwbench-load >/dev/null 2>&1
  docker run -d --name pwbench-pg --network pwbench --cpuset-cpus 4,5 --shm-size 1g \
    -e POSTGRES_USER=patchwell -e POSTGRES_PASSWORD=bench -e POSTGRES_DB=patchwell postgres:17 \
    -c shared_buffers=1GB -c effective_cache_size=3GB -c random_page_cost=1.1 -c max_connections=200 -c max_wal_size=4GB >/dev/null || fail 'PostgreSQL'
  docker run -d --name pwbench-load --network pwbench --cpuset-cpus 6,7 node:24-trixie-slim sleep infinity >/dev/null || fail 'the load container'
  until docker exec pwbench-pg pg_isready -q -h 127.0.0.1 -U patchwell; do sleep 1; done
  start original || exit 1 # migrates
  docker rm -f pwbench-app >/dev/null
  q <"$here/seed.sql" || fail 'the seed'
}

lists() {
  docker exec pwbench-pg mkdir -p /b/data
  q <"$here/lists.sql" || fail 'the lists'
  # one pro after every fourth customer
  docker exec pwbench-pg sh -c "awk 'NR==FNR{p[NR]=\$0;n=NR;next}{print; if(FNR%4==0){k++; print p[(k-1)%n+1]}}' /b/data/pros.tsv /b/data/customers.tsv >/b/data/mixed.tsv; wc -l /b/data/*.tsv"
  docker cp -q pwbench-pg:/b/data "$work/" && docker exec pwbench-load mkdir -p /b && docker cp -q "$work/data" pwbench-load:/b/ || fail 'copying the lists'
  q -c 'create database golden template patchwell' || fail 'the copy of the data'
}

js() { docker cp -q "$here/$1" pwbench-load:/b/ && docker exec pwbench-load node "/b/$@"; }

# The visits that change, on a fresh copy of the data.
changes() {
  local option=$1 out=/b/changes-$1.json pro late proposal
  DB=postgres q -c "drop database if exists changes" -c "create database changes template golden"
  late=$(sed -n 1p "$work/data/changes.tsv" | cut -f2) proposal=$(sed -n 1p "$work/data/changes.tsv" | cut -f5)
  docker exec pwbench-load rm -f "$out"
  export DB=changes
  NOW=2026-12-30T15:59:40Z start "$option" && js compare.js step "$out" cutoff-before || return 1
  NOW=2026-12-30T16:00:10Z start "$option" && js compare.js step "$out" cutoff-after || return 1
  start "$option" && js compare.js step "$out" start || return 1
  q -c "update reschedule_proposals set expires_at='2026-12-30 17:59:00' where id='$proposal'"
  js compare.js step "$out" late
  docker exec pwbench-app php artisan patchwell:assign-pro "$late" >/dev/null || return 1
  pro=$(q -c "select pro_id from visits where id='$late'")
  js compare.js step "$out" assigned "$pro"
  for step in move accept withdraw end; do js compare.js step "$out" $step; done
  q -c "select 'visits', md5(string_agg(v::text,'|' order by id)) from (select * from visits where updated_at>'2026-12-30') v" \
    -c "select 'proposals', md5(string_agg(p::text,'|' order by id)) from (select * from reschedule_proposals where closed_at>'2026-12-30') p" \
    -c "select 'days', sum(booked) from pro_days" -c "select 'jobs', count(*) from jobs" \
    -c "select 'events', string_agg(name,',' order by id) from analytics_events" >"$work/rows-$option.txt"
  docker rm -f pwbench-app >/dev/null
  unset DB
  q -c "drop database changes"
}

compare() {
  local option bad=0
  for option in $options; do
    q -c 'truncate cache'; READS=60 start "$option" || exit 1
    js compare.js save "/b/$option.json" || fail "$option"
    q -c 'truncate cache'; READS=60 NOW=2026-12-30T06:30:00Z start "$option" || exit 1
    js compare.js save "/b/early-$option.json" lists || fail "$option"
    changes "$option" || fail "$option, changes"
    [ "$option" = original ] && continue
    echo "== $option"
    for set in "" early- changes-; do js compare.js diff "/b/${set}original.json" "/b/$set$option.json" || bad=1; done
    cmp "$work/rows-original.txt" "$work/rows-$option.txt" && echo 'the same rows' || bad=1
  done
  echo '== the comparison can fail: one changed body and one changed status'
  docker exec pwbench-load node -e "const f=require('fs');const r=JSON.parse(f.readFileSync('/b/original.json'));r[40].body+=' ';r[50].status=201;f.writeFileSync('/b/broken.json',JSON.stringify(r))"
  js compare.js diff /b/original.json /b/broken.json && bad=1
  return $bad
}

# measure <machine> <round> <option> <list> <at once> <seconds> <warm-up>
measure() {
  local app pg result
  app=$(cpu pwbench-app) pg=$(cpu pwbench-pg)
  result=$(js load.js "/b/data/$4.tsv" "$5" "$6" "$7") || fail "load on $3"
  echo "{\"machine\":\"$1\",\"round\":$2,\"option\":\"$3\",\"list\":\"$4\",\"at_once\":$5,\"app_us\":$(($(cpu pwbench-app) - app)),\"pg_us\":$(($(cpu pwbench-pg) - pg)),\"memory\":$(memory),${result#\{}" >>"$out"
}

# speed: 4 CPUs. half: half a CPU and 1 GB, as the live task has, but for the web role alone.
speed() { every '4 CPUs' "$rounds" 5 8; }
half() { MEMORY=1g every 'half a CPU' 3 5 10 --cpus 0.5 -e OCTANE_WORKERS=2; }
every() { # every <machine> <rounds> <seconds one at a time> <seconds 8 at once> [docker arguments]
  local machine=$1 turns=$2 one=$3 eight=$4 round place option
  local names=($options)
  shift 4
  out=$work/runs-${machine// /-}.jsonl
  rm -f "$out"
  for round in $(seq "$turns"); do
    for place in 0 1 2 3; do
      option=${names[$(((place + round) % 4))]}
      q -c checkpoint
      start "$option" "$@" || exit 1
      measure "$machine" "$round" "$option" mixed 1 "$one" 2
      measure "$machine" "$round" "$option" mixed 8 "$eight" 2
    done
    echo "$machine, round $round done, $(date +%T)"
  done
  docker rm -f pwbench-app >/dev/null
}

tables() {
  cat "$work"/runs-*.jsonl >"$work/runs.jsonl"
  docker cp -q "$work/runs.jsonl" pwbench-load:/b/ && js analyze.js /b/runs.jsonl
}

clean() {
  docker rm -f pwbench-app pwbench-load pwbench-pg pwbench-scheduler pwbench-queue 2>/dev/null
  docker network rm pwbench
  for option in $options; do docker rmi "pwbench-$option"; done
}

for step in ${*:-build data lists compare speed half tables}; do
  case $step in
    build | data | lists | compare | speed | half | tables | clean) echo "# $step"; "$step" || fail "$step" ;;
    *) fail "unknown step $step" ;;
  esac
done
