#!/bin/sh
# API evidence for #14 part A. Prints markdown sections.
B=http://localhost:8014/api/v1
DB=/Users/isai/repos/patchwell/.claude/worktrees/t14-brands-4fba59/apps/api/database/database.sqlite
call() { # title, then curl args; prints status line and trimmed body
  title=$1; shift
  echo "#### $title"
  printf '    curl -sS -i'; for a in "$@"; do case $a in *Bearer*) printf " '%s'" "Authorization: Bearer <token>";; *) printf " '%s'" "$a";; esac; done; echo
  out=$(curl -sS -i "$@")
  echo "$out" | head -1 | sed 's/^/    /'
  echo "$out" | grep -i '^content-type' | sed 's/^/    /'
  echo "$out" | awk 'f{print} /^\r?$/{f=1}' | sed 's/"token":"\([0-9]*|\{0,1\}[A-Za-z0-9]\{6\}\)[^"]*"/"token":"\1…"/' | cut -c1-400 | sed 's/^/    /'
  echo
}
token() { curl -sS -X POST $B/auth/token -H 'Accept: application/json' -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"brand\":\"$2\"}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["data"]["token"])'; }
J='Content-Type: application/json'; A='Accept: application/json'
echo "### 4. Sign-in is narrowed by brand"
call "4.1 A Patchwell build signs in Morgan" -X POST $B/auth/token -H "$A" -H "$J" -d '{"email":"morgan@patchwell.test","brand":"patchwell"}'
call "4.2 A Quillmoor build signs in Rowan" -X POST $B/auth/token -H "$A" -H "$J" -d '{"email":"rowan@quillmoor.test","brand":"quillmoor"}'
call "4.3 A Patchwell build: Quillmoor's Avery gets 404" -X POST $B/auth/token -H "$A" -H "$J" -d '{"email":"avery@quillmoor.test","brand":"patchwell"}'
call "4.4 A Patchwell build: an email nobody has gets the same 404" -X POST $B/auth/token -H "$A" -H "$J" -d '{"email":"nobody@patchwell.test","brand":"patchwell"}'
call "4.5 A Quillmoor build: Patchwell's Dana gets 404" -X POST $B/auth/token -H "$A" -H "$J" -d '{"email":"dana@patchwell.test","brand":"quillmoor"}'
call "4.6 No brand is 422" -X POST $B/auth/token -H "$A" -H "$J" -d '{"email":"morgan@patchwell.test"}'
ROWAN=$(token rowan@quillmoor.test quillmoor); MORGAN=$(token morgan@patchwell.test patchwell)
MV=$(curl -sS $B/visits -H "$A" -H "Authorization: Bearer $MORGAN" | python3 -c 'import json,sys; print(json.load(sys.stdin)["data"][0]["id"])')
call "4.7 Rowan (Quillmoor) cannot read Morgan's visit" $B/visits/$MV -H "$A" -H "Authorization: Bearer $ROWAN"
RV=$(curl -sS $B/visits -H "$A" -H "Authorization: Bearer $ROWAN" | python3 -c 'import json,sys; d=json.load(sys.stdin)["data"]; print([v["id"] for v in d if v["notice"] and v["notice"]["code"]=="answer_needed"][0])')
V=$(curl -sS $B/visits/$RV -H "$A" -H "Authorization: Bearer $ROWAN")
P=$(echo "$V" | python3 -c 'import json,sys; print(json.load(sys.stdin)["data"]["proposal"]["id"])')
O=$(echo "$V" | python3 -c 'import json,sys; print(json.load(sys.stdin)["data"]["proposal"]["options"][0]["id"])')
echo "Rowan's visit waiting for an answer: pro $(echo "$V" | python3 -c 'import json,sys; print(json.load(sys.stdin)["data"]["pro"]["name"])')"; echo
call "4.8 Rowan accepts Avery's first date" -X POST $B/proposals/$P/accept -H "$A" -H "$J" -H "Authorization: Bearer $ROWAN" -H "Idempotency-Key: $(uuidgen)" -d "{\"option_id\":\"$O\"}"
echo "#### 4.9 The events of that change carry the acting user's brand"
echo '    sqlite3 database.sqlite "select e.name, e.brand, u.name from analytics_events e join users u on u.id = e.user_id order by e.id"'
sqlite3 -separator ' | ' "$DB" "select e.name, e.brand, u.name from analytics_events e join users u on u.id = e.user_id order by e.id" | sed 's/^/    /'
echo
echo "### 5. One brand per visit, sign-in names unique per brand"
echo "#### 5.1 Every seeded visit pairs within its brand"
echo '    sqlite3 database.sqlite "select v.brand, c.brand, p.brand, count(*) from visits v join users c on c.id = v.customer_id left join users p on p.id = v.pro_id group by 1, 2, 3"'
sqlite3 -separator ' | ' "$DB" "select v.brand, c.brand, p.brand, count(*) from visits v join users c on c.id = v.customer_id left join users p on p.id = v.pro_id group by 1, 2, 3" | sed 's/^/    /'
echo
echo "#### 5.2 Assigning Quillmoor's Jules to one of Morgan's visits is refused by the database"
q="pragma foreign_keys = on; update visits set pro_id = (select id from users where email = 'jules@quillmoor.test') where id = '$MV';"
echo "    sqlite3 database.sqlite \"$q\""
sqlite3 "$DB" "$q" 2>&1 | sed 's/^/    /'
echo "    pro of that visit after the attempt: $(sqlite3 "$DB" "select u.email from visits v join users u on u.id = v.pro_id where v.id = '$MV'")"
echo
echo "#### 5.3 Patchwell's Kai can be assigned to it"
q="pragma foreign_keys = on; update visits set pro_id = (select id from users where email = 'kai@patchwell.test') where id = '$MV'; select u.email from visits v join users u on u.id = v.pro_id where v.id = '$MV';"
echo "    sqlite3 database.sqlite \"$q\""
sqlite3 "$DB" "$q" 2>&1 | sed 's/^/    /'
q="pragma foreign_keys = on; update visits set pro_id = (select id from users where email = 'dana@patchwell.test') where id = '$MV';"
sqlite3 "$DB" "$q"
echo "    (put back to Dana afterwards)"
echo
echo "#### 5.4 The same email can exist once in each brand, not twice in one"
q="insert into users (name, email, password, role, brand) values ('Morgan', 'morgan@patchwell.test', 'x', 'customer', 'quillmoor');"
echo "    sqlite3 database.sqlite \"$q\""; sqlite3 "$DB" "$q" 2>&1 | sed 's/^/    /'; echo "    -> inserted: $(sqlite3 "$DB" "select count(*) from users where email = 'morgan@patchwell.test'") rows with that email"
q="insert into users (name, email, password, role, brand) values ('Morgan', 'morgan@patchwell.test', 'x', 'customer', 'quillmoor');"
echo "    sqlite3 database.sqlite \"$q\"   (again)"; sqlite3 "$DB" "$q" 2>&1 | sed 's/^/    /'
call "5.5 With both, each brand's sign-in finds its own Morgan" -X POST $B/auth/token -H "$A" -H "$J" -d '{"email":"morgan@patchwell.test","brand":"quillmoor"}'
sqlite3 "$DB" "delete from users where email = 'morgan@patchwell.test' and brand = 'quillmoor'"
echo "    (the extra row removed afterwards)"
