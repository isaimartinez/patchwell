#!/bin/sh
# Signs in as a seeded customer and lists their visits, against a running API (docs/deploy.md).
#   scripts/deploy-smoke.sh http://127.0.0.1:8080                                  the image in CI
#   scripts/deploy-smoke.sh https://<id>.cloudfront.net rowan@quillmoor.test quillmoor   live, per brand
# Only the seeded, fictional people are used. Exits 1 on the first failure.
base=${1:?usage: scripts/deploy-smoke.sh <base url> [email] [brand]}
email=${2:-morgan@patchwell.test}
brand=${3:-patchwell}
api="${base%/}/api/v1"

token=$(curl -fsS -X POST "$api/auth/token" \
  -H 'Accept: application/json' -H 'Content-Type: application/json' \
  -d "{\"email\":\"$email\",\"brand\":\"$brand\"}" |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const b=JSON.parse(s);process.stdout.write(b.token??b.data?.token??"")})') || {
  echo "SMOKE FAIL: sign-in" >&2
  exit 1
}
[ -n "$token" ] || { echo "SMOKE FAIL: sign-in returned no token" >&2; exit 1; }

count=$(curl -fsS "$api/visits" -H 'Accept: application/json' -H "Authorization: Bearer $token" |
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(String(JSON.parse(s).data.length)))') || {
  echo "SMOKE FAIL: visits" >&2
  exit 1
}
[ "$count" -gt 0 ] || { echo "SMOKE FAIL: no visits" >&2; exit 1; }

curl -fsS -X DELETE "$api/auth/token" -H 'Accept: application/json' -H "Authorization: Bearer $token" >/dev/null || true
echo "SMOKE OK: signed in as $email ($brand) and listed $count visits at $api"
