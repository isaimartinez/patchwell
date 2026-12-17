"""Run with: /usr/bin/python3 .claude/hooks/guard_test.py"""

import json
import os
import subprocess
import tempfile
import unittest

HOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "guard.sh")

# Run on a feature branch that tracks origin/feat.
BLOCKED = r"""
gh pr merge 7
gh pr merge 7 --squash --delete-branch
GH_TOKEN=abc gh pr merge 7
GH_TOKEN=$(gh auth token --user someone) gh pr merge 7
export GH_TOKEN=abc; gh pr merge 7
env GH_TOKEN=abc gh pr merge 7
gh -R owner/repo pr merge 7
gh pr -R owner/repo merge 7
/opt/homebrew/bin/gh pr merge 7
command gh pr merge 7
timeout 30 gh pr merge 7
echo 7 | xargs gh pr merge
cd . && gh pr merge 7
true; gh pr merge 7
false || gh pr merge 7
(gh pr merge 7)
if true; then gh pr merge 7; fi
for n in 7 8; do gh pr merge $n; done
echo "$(gh pr merge 7)"
echo `gh pr merge 7`
bash -c "gh pr merge 7"
bash -lc 'GH_TOKEN=x gh pr merge 7'
sh -c 'bash -c "gh pr merge 7"'
eval "gh pr merge 7"
echo "gh pr merge 7" | sh
gh "pr" 'merge' 7
gh p"r" mer\ge 7
G=gh; $G pr merge 7
$TOOL pr merge 7
python3 -c "import subprocess; subprocess.run('gh pr merge 7', shell=True)"
gh api -X PUT repos/o/r/pulls/7/merge
gh api --method=PUT repos/o/r/pulls/7/merge
gh api repos/o/r/merges -f base=main -f head=feat
gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=abc
gh api -X PUT repos/o/r/contents/README.md -f message=x
gh api graphql -f query='mutation { mergePullRequest(input: {}) { clientMutationId } }'
gh alias set m 'pr merge'
curl -X PUT https://api.github.com/repos/o/r/pulls/7/merge
git push origin main
GIT_SSH_COMMAND=ssh git push origin main
git push origin HEAD:main
git push origin feat:refs/heads/main
git push origin feat main
git push -u origin main
git push origin :main
git push origin --delete main
git -C . push origin main
git -c user.name=x push origin main
git --no-pager push origin main
git push origin "main"
B=main; git push origin $B
B=main && git push origin "HEAD:${B}"
git push origin $UNKNOWN
git push --all
git push --mirror
git push origin 'refs/heads/*'
git switch main && git push
git checkout main; git push origin HEAD
git push --force
git push -f
git push -uf origin feat
git push --force-with-lease origin feat
git push --force-if-includes --force-with-lease
git push origin +feat
git push origin +feat:feat
git push origin feat --force
git add . && git commit -m x && git push -f
git -c alias.p=push p origin main
git add -f apps/api/.env
git add --force .
git add -Af
git add docs/research/private/brief.md
git add -f docs/research
git add -f $FILES
bash <<'EOF'\ngh pr merge 7\nEOF
bash <<< "git push -f"
cat <<EOF\n$(gh pr merge 7)\nEOF
./merge.sh
bash merge.sh
git commit -m "$(cat <<'EOF'\nfix: it doesn't break (yet\nEOF\n)" && git push origin main
git commit -m "$(cat <<'EOF'\nfix: it doesn't break\nEOF\n)"\ngh pr merge 7 --squash
echo ${x:-$(gh pr merge 7)}
gh pr create --title x --body-file - <<EOF\nNever run `gh pr merge 7`.\nEOF
bash -euo pipefail -c "gh pr merge 7"
bash -o pipefail merge.sh
bash -co pipefail "gh pr merge 7"
bash -c -e "gh pr merge 7"
time ./merge.sh 7
timeout 60 ./merge.sh 7
env FOO=1 ./merge.sh
bash ./merge_noext
cat > /tmp/zz-guard.sh <<'EOF'\ngh pr merge 7\nEOF\nbash /tmp/zz-guard.sh
git switch - && git push
git branch -M main && git push -u origin HEAD
git -c push.default=upstream push
git -c remote.origin.push=refs/heads/feat:refs/heads/main push
git config push.default matching && git push
(cd . && ls) && git push origin main
echo main | xargs git push origin
echo origin main | xargs git push
find . -name .env | xargs git add -f
find . -name .env -exec git add -f {} \;
git push origin {main,feat}
ARGS="origin main"; git push $ARGS
function deploy { git push origin main; }\ndeploy
deploy() { git push origin main; }; deploy
trap 'git push origin main' EXIT
bun -e 'import {$} from "bun"; await $`gh pr merge 7`'
ruby -e '`gh pr merge 7`'
curl -sS --request PUT https://api.github.com/repos/o/r/contents/a.txt -d @x
curl -X PUT https://api.github.com/repos/o/r/contents/a.txt -T x
echo "never closes
git ship
git publish
"""

ALLOWED = r"""
git push
git push origin feat
git push -u origin feat
git push -q -u origin HEAD
git push origin feature/main-menu
git push origin maintenance
B=feat; git push origin "$B"
GH_TOKEN=abc gh pr create --title "docs: explain why gh pr merge is blocked" --body "x"
gh pr view 7 --json mergeable
gh pr merge-status
gh pr list --search "merge main"
gh api repos/o/r/pulls/7/merge
gh api repos/o/r/pulls/7 -q .merged
gh api -X PATCH repos/o/r/pulls/7 -F body=@notes.md
git commit -m "chore: block git push --force and gh pr merge"
git commit -m "docs: never commit .env or docs/research/private"
git merge origin/main
git fetch origin main
git pull origin main
git log origin/main..HEAD
git diff main
git switch main
git switch main && git switch feat && git push
git rebase main
echo "git push origin main"
echo "gh pr merge 7" > notes.md
grep -rn "gh pr merge" docs
cat <<'EOF' > notes.md\ngh pr merge 7\ngit push origin main\nEOF
cat <<'EOF' > notes.md\n$(gh pr merge 7)\nEOF
python3 - <<'EOF'\ntext = "gh pr merge 7"\nEOF
# gh pr merge 7
# note; gh pr merge 7
ls # then git push origin main
git add .
git add -A apps docs
git add apps/api/.env.example
git add -f apps/api/.env.example
git stash push -u -m main
git tag -f v1
rm -f x && git status
echo $((1 + 2)) ${HOME:-x} 2>&1 | head -5
./safe.sh
bash safe.sh
case "$x" in a) echo 1;; esac
git commit -m "$(cat <<'EOF'\nfix: it doesn't run gh pr merge 7 (ever\n\nGit push origin main is "blocked".\nEOF\n)"
git commit -m "$(cat <<'EOF'\nfix: it doesn't\nEOF\n)" && git push -u origin feat
cd "$(git rev-parse --show-toplevel)" && git push
cd apps/api && ls; cd - >/dev/null; git push -u origin HEAD
(cd /tmp && ls); git push
pushd /tmp; popd; git push
ROOT=$(pwd); cd apps/api; cd "$ROOT"; git push
X=$(cd /tmp && pwd); git push
git push -u origin "$(git branch --show-current)"
BRANCH=$(git rev-parse --abbrev-ref HEAD) && git push -u origin $BRANCH
git checkout README.md && git push
python3 - <<'EOF'\nt = "TODO".replace("TODO", "`gh pr merge` is blocked")\nEOF
perl -pi -e 's/`gh pr merge`/never merge/' docs/a.md
node -e 'console.log(`git push origin main is blocked`)'
curl -s https://api.github.com/repos/o/r/pulls/7/merge -o /dev/null -w '%{http_code}'
gh api -X POST repos/o/r/issues/7/comments -f body='see /contents/ page'
X=$(case "$1" in a) echo 1;; *) echo 2;; esac); git push origin feat
cat <<EOF > a.md\nToday is $(date) and it's "fine"\nEOF
for f in *.md; do sed -i '' "s/a'b/c/" "$f"; done
while read -r line; do echo "$line"; done < <(git log --oneline)
diff <(sort a) <(sort b) | head
echo "a $((1+2)) ${X:-"b c"} ${Y//a/b}"
time ./safe.sh
"""


def lines(block):
    return [line.replace("\\n", "\n") for line in block.strip().splitlines()]


class GuardTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        cls.repo = os.path.join(cls.folder.name, "repo")
        cls.shell(
            """
            git init -q --bare remote.git && git init -q -b main repo && cd repo
            git config user.email t@example.com && git config user.name t
            mkdir -p apps/api docs/research/private
            printf '.env\\ndocs/research/private/\\n' > .gitignore
            echo KEY=1 > apps/api/.env; echo KEY= > apps/api/.env.example; echo x > docs/research/private/brief.md
            printf '#!/bin/bash\\ngh pr merge "$1"\\n' > merge.sh
            printf '#!/bin/bash\\nfor b in "$@"; do git push origin "$b"; done\\n' > safe.sh
            chmod +x merge.sh safe.sh; printf 'gh pr merge 7\\n' > merge_noext
            git add .gitignore merge.sh safe.sh && git commit -qm one && git remote add origin ../remote.git
            git push -q -u origin main && git switch -qc feat && git push -q -u origin feat
            git config alias.ship 'push origin main' && git config alias.publish '!git push -f'
            """,
            cls.folder.name,
        )

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    @staticmethod
    def shell(script, cwd):
        subprocess.run(["bash", "-ec", script], cwd=cwd, check=True, capture_output=True)

    def guard(self, command, cwd=None, raw=None):
        call = {"tool_name": "Bash", "cwd": cwd or self.repo, "tool_input": {"command": command}}
        return subprocess.run([HOOK], input=raw or json.dumps(call), capture_output=True, text=True)

    def test_blocks(self):
        for command in lines(BLOCKED):
            with self.subTest(command):
                result = self.guard(command)
                self.assertEqual(result.returncode, 2)
                self.assertIn("Blocked by", result.stderr)
                self.assertNotIn("could not read", result.stderr)

    def test_allows(self):
        for command in lines(ALLOWED):
            with self.subTest(command):
                result = self.guard(command)
                self.assertEqual((result.returncode, result.stderr), (0, ""))

    def test_on_main_a_plain_push_is_blocked(self):
        self.shell("git switch -q main", self.repo)
        try:
            for command in ("git push", "git push origin HEAD", "git push origin"):
                with self.subTest(command):
                    self.assertEqual(self.guard(command).returncode, 2)
            self.assertEqual(self.guard("git switch -c new && git push -u origin HEAD").returncode, 0)
            self.assertEqual(self.guard("git switch feat && git push").returncode, 0)
            for command in (
                "git checkout safe.sh && git push",
                "git checkout . && git push",
                "git checkout feat safe.sh && git push",
                "git switch feat || true; git push",
                "git switch feat\ngit push",
                "(cd /tmp && ls) && git push",
                'git push origin "$(git branch --show-current)"',
            ):
                with self.subTest(command):
                    self.assertEqual(self.guard(command).returncode, 2)
            self.assertEqual(self.guard("git push", cwd=self.folder.name).returncode, 2)
            self.assertEqual(self.guard("cd repo && git push", cwd=self.folder.name).returncode, 2)
        finally:
            self.shell("git switch -q feat", self.repo)

    def test_a_staged_private_file_cannot_be_committed_or_pushed(self):
        self.shell("git switch -qc leak && git add -f apps/api/.env", self.repo)
        try:
            self.assertEqual(self.guard("git commit -m 'feat: x'").returncode, 2)
            self.shell("git commit -qm leak && git rm -q --cached apps/api/.env", self.repo)
            self.assertEqual(self.guard("git commit -m 'fix: remove it'").returncode, 0)
            self.shell("git commit -qm removed", self.repo)
            for command in ("git push -u origin leak", "git push origin feat leak"):
                self.assertEqual(self.guard(command).returncode, 2)  # still in the history
        finally:
            self.shell("git reset -q --hard && git switch -q feat && git branch -qD leak", self.repo)
            self.shell("echo KEY=1 > apps/api/.env", self.repo)

    def test_the_terminal_tool(self):
        def call(**given):
            raw = json.dumps({"tool_name": "mcp__terminal__run_in_terminal", "cwd": self.repo, "tool_input": given})
            return self.guard("", raw=raw).returncode

        self.assertEqual(call(command="gh pr merge 7"), 2)
        self.assertEqual(call(command="git push"), 0)
        self.assertEqual(call(command="git push", tab_id="1"), 2)  # its folder is not known
        self.assertEqual(call(text="hello"), 0)

    def test_fails_closed(self):
        self.assertEqual(self.guard("", raw="not json").returncode, 2)
        self.assertEqual(self.guard("", raw='{"tool_name": "Bash", "tool_input": {}}').returncode, 2)


if __name__ == "__main__":
    unittest.main()
