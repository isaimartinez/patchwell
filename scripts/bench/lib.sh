# Shared by run.sh and leaks-test.sh. Needs jq, and Docker with 8 CPUs, 6 GB free and 15 GB of disk.
# Everything it starts is called pwbench-*. It publishes one port, only on 127.0.0.1.
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
root=$(cd "$here/../.." && pwd)
work=$root/build/bench # git ignores build/
original=45ba908       # main before #105
options="original query persistent octane"
port=${BENCH_PORT:-18106}
key=base64:YSBrZXkgdXNlZCBvbmx5IGJ5IHRoZSBiZW5jaCAzMmI= # not a secret: it only ever runs here
mkdir -p "$work"

q() { docker exec -i pwbench-pg psql -U patchwell -d "${DB:-patchwell}" -qAtF$'\t' -v ON_ERROR_STOP=1 "$@"; }

# create <container> <option> <role> [docker arguments]: one role of one option, on CPUs 0 to 3.
create() {
  local name=$1 option=$2 role=$3
  shift 3
  docker run -d --name "$name" --network pwbench --cpuset-cpus 0-3 --memory "${MEMORY:-2g}" \
    -e APP_KEY=$key -e APP_URL=http://localhost:8080 -e LOG_LEVEL=warning \
    -e DB_CONNECTION=pgsql -e DB_HOST=pwbench-pg -e DB_DATABASE="${DB:-patchwell}" -e DB_USERNAME="${ROLE:-patchwell}" -e DB_PASSWORD=bench \
    -e BENCH_READS="${READS:-100000000}" -e BENCH_NOW="${NOW-2026-12-30T18:00:00Z}" "$@" "pwbench-$option" "$role" >/dev/null
}

# start <option> [docker arguments]: the web role, and waits until it answers.
start() {
  local option=$1
  shift
  docker rm -f pwbench-app >/dev/null 2>&1
  create pwbench-app "$option" web -p "127.0.0.1:$port:8080" "$@" || return 1
  for _ in $(seq 120); do
    curl -sf -o /dev/null -m 2 "http://127.0.0.1:$port/up" && return 0
    sleep 0.5
  done
  echo "pwbench-$option did not start:" >&2
  docker logs --tail 20 pwbench-app >&2
  return 1
}

cpu() { docker exec "$1" awk '/^usage_usec/{print $2}' /sys/fs/cgroup/cpu.stat; }
memory() { docker exec pwbench-app awk '/^(anon|shmem) /{s+=$2} END{printf "%.0f", s/1048576}' /sys/fs/cgroup/memory.stat; }
