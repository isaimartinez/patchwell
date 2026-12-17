"""Blocks the commands that only a human may run in this repository.

It reads the command the way a shell does (quotes, chains, substitutions, here-docs, variables set
in the same command), so a variable prefix or `bash -c` does not hide a merge, and a commit message
that only mentions one is not blocked. What it cannot work out, it blocks.

It stops mistakes. It is not a security boundary: a program can still run git by itself.
"""

import json
import os
import re
import subprocess
import sys

MAIN = "main"
SHELLS = {"sh", "bash", "zsh", "dash", "ksh"}
WRAPPERS = {
    "env", "command", "builtin", "exec", "nohup", "sudo", "doas", "time", "timeout", "gtimeout", "nice",
    "stdbuf", "xargs", "caffeinate", "noglob", "nocorrect", "arch", "find", "watch", "parallel", "setsid",
}  # fmt: skip
ADD_ARGUMENTS = {"xargs", "parallel", "find"}  # these put words on the command that are not visible here
KEYWORDS = {"{", "}", "!", "if", "then", "elif", "else", "fi", "while", "until", "do", "done", "coproc"}
DECLARATIONS = {"export", "local", "declare", "readonly", "typeset"}
INTERPRETERS = re.compile(r"^(python[\d.]*|node|deno|bun|perl|ruby|php)$")
RUNS_PROGRAMS = re.compile(r"subprocess|os\.system|popen|child_process|exec\(|system\(|passthru|\$`", re.I)
RISKY_TEXT = re.compile(
    r"\bgh\b.{0,80}?\bpr\b.{0,40}?\bmerge\b"
    r"|\bgit\b.{0,80}?\bpush\b.{0,120}?(--force|--mirror|\s-f\b|\bmain\b)",
    re.S,
)
MERGE_MUTATIONS = re.compile(
    r"mergePullRequest|enablePullRequestAutoMerge|enqueuePullRequest|mergeBranch|createCommitOnBranch|updateRef\b"
)
KNOWN_VARS = ("HOME", "PWD", "USER", "TMPDIR")


class Blocked(Exception):
    pass


# --- Reading the command -------------------------------------------------------------------------
# A word is a list of parts: ("text", s), ("quoted", s), ("var", name), ("quoted var", name) or
# ("dynamic", source). The strings "(" and ")" in the list of commands mark a subshell.


class Command:
    def __init__(self, joined=None):
        self.words = []
        self.joined = joined  # the separator before it
        self.stdin = None  # text given with << or <<<
        self.outputs = []  # files it writes with > or >>


class Reader:
    def __init__(self, text, i=0, closer=None):
        self.text, self.i, self.closer = text, i, closer
        self.commands = []
        self.command = Command()
        self.word = None
        self.redirect = None
        self.heredocs = []
        self.cases = 0

    def add(self, kind, value):
        if self.word is None:
            self.word = []
        self.word.append((kind, value))

    def end_word(self):
        if self.word is None:
            return
        word, self.word = self.word, None
        if self.redirect is None:
            if not self.command.words and plain(word) in ("case", "esac"):
                self.cases += 1 if plain(word) == "case" else -1
            self.command.words.append(word)
        elif self.redirect == "<<<":
            self.command.stdin = plain(word)
        elif self.redirect in ("<<", "<<-"):
            quoted = any(kind.startswith("quoted") for kind, _ in word)
            self.heredocs.append((self.command, plain(word), self.redirect == "<<-", quoted))
        elif self.redirect in (">", ">>", ">|"):
            self.command.outputs.append(word)
        self.redirect = None

    def end_command(self, separator=None):
        self.end_word()
        if self.command.words:
            self.commands.append(self.command)
            self.command = Command(separator)
        elif separator:
            self.command.joined = separator

    def inner(self, start):
        """Reads the commands between ( and ) in a subshell or a substitution."""
        reader = Reader(self.text, start, ")")
        self.commands += ["(", *reader.read(), ")"]
        return reader.i

    def dollar(self, i, quoted=False):
        """Reads the $ at i. Returns the index after it."""
        text = self.text
        if text.startswith("$((", i):
            depth, end = 0, i + 1
            while end < len(text):
                depth += (text[end] == "(") - (text[end] == ")")
                end += 1
                if depth == 0:
                    self.add("dynamic", text[i:end])
                    return end
        if text.startswith("$(", i):
            end = self.inner(i + 2)
            self.add("dynamic", text[i:end])
            return end
        if text.startswith("${", i):
            simple = re.compile(r"\$\{(\w+)\}").match(text, i)
            if simple:
                self.add("quoted var" if quoted else "var", simple.group(1))
                return simple.end()
            reader = Reader(text)
            end = reader.quoted_text(i + 2, "}")
            self.commands += reader.commands
            self.add("dynamic", text[i:end])
            return end
        name = re.compile(r"\$(\w+|[@*#?$!-])").match(text, i)
        if not name:
            self.add("quoted", "$")
            return i + 1
        self.add("quoted var" if quoted else "var", name.group(1))
        return name.end()

    def backtick(self, i):
        end = i + 1
        while end < len(self.text) and self.text[end] != "`":
            end += 2 if self.text[end] == "\\" else 1
        if end >= len(self.text):
            raise Blocked("a backtick in this command never closes.")
        self.commands += ["(", *Reader(self.text[i + 1 : end]).read(), ")"]
        self.add("dynamic", self.text[i : end + 1])
        return end + 1

    def quoted_text(self, i, closer):
        """Reads up to `closer`, with the rules of double quotes. Without one, reads to the end."""
        text = self.text
        self.add("quoted", "")
        while i < len(text):
            c = text[i]
            if c == closer:
                return i + 1
            if c == "\\":
                following = text[i + 1 : i + 2]
                if following != "\n":
                    self.add("quoted", following if following in ('"', "\\", "$", "`") else text[i : i + 2])
                i += 2
            elif c == "$":
                i = self.dollar(i, quoted=True)
            elif c == "`":
                i = self.backtick(i)
            elif c == '"':  # only inside ${...} or a here-doc
                i = self.quoted_text(i + 1, '"') if closer == "}" else i + 1
            else:
                self.add("quoted", c)
                i += 1
        if closer:
            raise Blocked("a quote or bracket in this command never closes.")
        return i

    def heredoc_bodies(self, i):
        """Called after a newline. A body is data, except for what the shell expands in it."""
        for command, end_mark, strip_tabs, quoted in self.heredocs:
            lines, closed = [], False
            while i < len(self.text) and not closed:
                end = self.text.find("\n", i)
                end = len(self.text) if end < 0 else end
                line = self.text[i:end]
                i = end + 1
                closed = (line.lstrip("\t") if strip_tabs else line) == end_mark
                if not closed:
                    lines.append(line)
            if not closed:
                raise Blocked("the here-doc that should end with `%s` never does." % end_mark)
            command.stdin = "\n".join(lines)
            if not quoted:
                reader = Reader(command.stdin)
                reader.quoted_text(0, None)
                self.commands += reader.commands
        self.heredocs = []
        return i

    def read(self):
        text, i = self.text, self.i
        while i < len(text):
            c = text[i]
            if c == "\\":
                if text[i + 1 : i + 2] != "\n":
                    self.add("quoted", text[i + 1 : i + 2])
                i += 2
            elif c == "'":
                end = text.find("'", i + 1)
                if end < 0:
                    raise Blocked("a quote in this command never closes.")
                self.add("quoted", text[i + 1 : end])
                i = end + 1
            elif c == '"':
                i = self.quoted_text(i + 1, '"')
            elif text.startswith("$'", i):
                end = re.compile(r"(?:[^'\\]|\\.)*", re.S).match(text, i + 2).end()
                self.add("quoted", re.sub(r"\\(.)", r"\1", text[i + 2 : end], flags=re.S))
                i = end + 1
            elif c == "$":
                i = self.dollar(i)
            elif c == "`":
                i = self.backtick(i)
            elif c == "#" and self.word is None:
                end = text.find("\n", i)
                i = len(text) if end < 0 else end
            elif c in "<>" or text.startswith("&>", i):
                if text.startswith(("<(", ">("), i):
                    end = self.inner(i + 2)
                    self.add("dynamic", text[i:end])
                    i = end
                    continue
                operator = re.compile(r"<<<|<<-?|&>>?|>>|>\||[<>]&|<>|[<>]").match(text, i).group(0)
                if self.word and all(kind == "text" and value.isdigit() for kind, value in self.word):
                    self.word = None  # the 2 in 2>&1
                self.end_word()
                self.redirect = operator
                i += len(operator)
            elif c == "\n":
                self.end_command("\n")
                i = self.heredoc_bodies(i + 1)
            elif c == "(":
                self.end_command()
                i = self.inner(i + 1)
            elif c == ")":
                self.end_command()
                i += 1
                if self.closer and not self.cases:
                    self.i = i
                    return self.commands
            elif c in ";&|":
                operator = text[i : i + 2] if text[i : i + 2] in ("&&", "||", ";;", "|&") else c
                self.end_command(operator)
                i += len(operator)
            elif c.isspace():
                self.end_word()
                i += 1
            else:
                self.add("text", c)
                i += 1
        if self.closer:
            raise Blocked("a bracket in this command never closes.")
        if self.heredocs:
            raise Blocked("a here-doc in this command has no text.")
        self.end_command()
        return self.commands


def plain(word):
    return "".join("$" + value if kind.endswith("var") else value for kind, value in word)


# --- Deciding ------------------------------------------------------------------------------------


def is_private(path):
    name = os.path.basename(path.rstrip("/"))
    env_file = name == ".env" or (name.startswith(".env.") and not name.endswith(".example"))
    return env_file or "docs/research/private" in path


def positionals(values, with_value):
    """The arguments that are not options. `with_value` lists the options that take one."""
    found, skip = [], False
    for value in values:
        if skip:
            skip = False
        elif value in with_value:
            skip = True
        elif not value.startswith("-"):
            found.append(value)
    return found


class Guard:
    def __init__(self, cwd, inside_script=False):
        self.cwd = cwd
        self.previous = None
        self.stack = []
        self.vars = {name: os.environ[name] for name in KNOWN_VARS if name in os.environ}
        self.branches = None  # where the current branch may be after a switch in the same command
        self.doubt = []  # the branch to count again if that switch may have failed
        self.push_config = False
        self.written = {}
        self.inside_script = inside_script

    def run(self, text):
        self.text = text
        self.check(text)

    def check(self, text):
        saved = []
        for command in Reader(text).read():
            if command == "(":
                saved.append((self.cwd, self.previous, dict(self.vars), self.branches, self.doubt))
            elif command == ")":
                self.cwd, self.previous, self.vars, self.branches, self.doubt = saved.pop()
            else:
                self.check_command(command)

    def current_branches(self):
        if self.branches is None:
            branch = self.git("symbolic-ref", "--short", "HEAD")
            return [branch]
        return self.branches

    def substitution(self, source):
        """The value of the few substitutions that are safe and common."""
        inner = " ".join(source.strip("$()`").split())
        if inner == "pwd":
            return self.cwd
        if inner == "git rev-parse --show-toplevel":
            return self.git("rev-parse", "--show-toplevel")
        if inner in ("git branch --show-current", "git rev-parse --abbrev-ref HEAD", "git symbolic-ref --short HEAD"):
            branches = self.current_branches()
            return branches[0] if len(branches) == 1 else None
        return None

    def resolve(self, word):
        """Returns [(value, known)]: one word, or several when an unquoted variable has spaces."""
        value, known, splits = "", True, False
        for kind, part in word:
            found = part if kind in ("text", "quoted") else None
            if kind.endswith("var"):
                found = self.vars.get(part)
                splits = splits or kind == "var" and " " in (found or "").strip()
            elif kind == "dynamic":
                found = self.substitution(part)
            if found is None:
                known = False
                found = "$" + part if kind.endswith("var") else part
            value += found
        unquoted = "".join(part if kind == "text" else " " for kind, part in word)
        if re.search(r"\{[^{}\s]*,[^{}\s]*\}", unquoted):
            known = False
        return [(part, known) for part in value.split()] if splits else [(value, known)]

    def check_command(self, command):
        if command.joined != "&&" and self.doubt:
            self.branches, self.doubt = (self.branches or []) + self.doubt, []
        words, named = [], False
        for word in command.words:
            assignment = not words and re.match(r"(\w+)\+?=", plain(word))
            resolved = self.resolve(word)
            if assignment:
                value = " ".join(value for value, _ in resolved).split("=", 1)[1]
                self.vars[assignment.group(1)] = value if resolved[0][1] else None
            elif not words and resolved[0][0] in DECLARATIONS | KEYWORDS:
                continue
            elif not words and resolved[0][0] == "function":
                named = True
            elif named:
                named = False  # the name of the function; its body follows
            else:
                words += resolved
        for output in command.outputs:
            path, known = self.resolve(output)[0]
            if command.stdin is not None and known and self.cwd:
                self.written[os.path.normpath(os.path.join(self.cwd, path))] = command.stdin
        if words:
            self.check_words(words, command)

    def check_words(self, words, command):
        first, known = words[0]
        name = os.path.basename(first)
        rest = words[1:]
        values = [value for value, _ in rest]

        if not known:  # `$TOOL pr merge`: it could be either
            self.check_gh(values)
            self.check_git(rest)
        elif name in WRAPPERS:
            self.check_wrapper(name, rest, command)
        elif name in ("cd", "pushd", "popd"):
            self.change_folder(name, rest)
        elif name == "eval":
            self.check(" ".join(values))
        elif name == "trap" and rest:
            self.check(values[0])
        elif name in SHELLS or name in ("source", "."):
            self.check_shell(rest, command)
        elif name == "git":
            self.check_git(rest)
        elif name == "gh":
            self.check_gh(values)
        elif name == "curl":
            self.check_curl(values)
        elif INTERPRETERS.match(name):
            self.check_interpreter(name, values, command)
        elif "/" in first:
            self.check_script(first)

    def check_wrapper(self, name, rest, command):
        if name in ADD_ARGUMENTS:
            rest = [(value, known and value != "{}") for value, known in rest] + [("<more arguments>", False)]
        for value, _ in rest:
            if name == "env" and " " in value and not value.startswith("-"):
                self.check(value)  # env -S "git push ..."
        runs_next = True
        for i, (value, _) in enumerate(rest):
            inner = os.path.basename(value)
            tool = inner in SHELLS or inner in ("git", "gh", "eval", "curl") or INTERPRETERS.match(inner)
            if tool or inner in WRAPPERS:
                return self.check_words(rest[i:], command)
            if runs_next and not re.match(r"-|\w+=|[\d.]+[smhd]?$", value):
                runs_next = False
                if "/" in value:
                    self.check_script(value)

    def change_folder(self, name, rest):
        if name == "popd":
            self.cwd = self.stack.pop() if self.stack else None
            return
        targets = [word for word in rest if word[0] == "-" or not word[0].startswith("-")]
        target, known = targets[0] if targets else (os.environ.get("HOME", "/"), True)
        before = self.cwd
        if target == "-":
            self.cwd = self.previous
        else:
            self.cwd = os.path.join(self.cwd or "/", os.path.expanduser(target)) if known else None
        self.previous = before
        if name == "pushd":
            self.stack.append(before)

    def check_shell(self, rest, command):
        runs_text = skip = False
        for value, _ in rest:
            if skip:
                skip = False
            elif value in ("--rcfile", "--init-file"):
                skip = True
            elif re.fullmatch(r"[-+][a-zA-Z]+", value):
                runs_text = runs_text or "c" in value
                skip = value[-1] in "oO"
            elif not value.startswith("--"):
                return self.check(value) if runs_text else self.check_script(value, shell=True)
        if command.stdin is not None:
            self.check(command.stdin)
        elif command.joined in ("|", "|&") and RISKY_TEXT.search(self.text):
            raise Blocked("this pipes a merge, or a push to main or with force, into a shell.")

    def check_script(self, path, shell=False):
        """Looks inside a shell script. Only clear cases block here, since scripts use variables."""
        if self.inside_script or not self.cwd:
            return
        path = os.path.normpath(os.path.join(self.cwd, os.path.expanduser(path)))
        text = self.written.get(path)
        if text is None:
            try:
                with open(path, encoding="utf-8") as file:
                    text = file.read(200_000)
            except (OSError, UnicodeDecodeError):
                return
        if shell or path.endswith((".sh", ".zsh", ".bash")) or re.match(r"#!.*\b(ba|z|da|k)?sh\b", text):
            Guard(self.cwd, inside_script=True).run(text)

    def check_interpreter(self, name, values, command):
        code = [values[i + 1] for i, value in enumerate(values[:-1]) if re.fullmatch(r"-\w*[cer]|--eval", value)]
        for text in code + [command.stdin or ""]:
            runs = RUNS_PROGRAMS.search(text)
            if name in ("ruby", "php", "perl") and not any(re.fullmatch(r"-\w*[pn]\w*", value) for value in values):
                runs = runs or re.search(r"`\s*(gh|git)\b", text)
            if runs and RISKY_TEXT.search(text):
                raise Blocked("this program runs a merge, or a push to main or with force.")

    # git

    def git(self, *args):
        if not self.cwd:
            return None
        try:
            result = subprocess.run(["git", "-C", self.cwd, "-c", "core.quotePath=false", *args], capture_output=True, text=True, timeout=10)
        except (OSError, subprocess.SubprocessError):
            return None
        return result.stdout.strip() if result.returncode == 0 else None

    def check_git(self, words, depth=0):
        before, config = self.cwd, self.push_config
        is_config = any(value == "config" for value, _ in words[:3])
        try:
            self.check_git_here(words, depth)
        finally:
            self.cwd = before  # -C and -c apply to one command only
            if not is_config:
                self.push_config = config

    def check_git_here(self, words, depth):
        i = 0
        while i < len(words) and words[i][0].startswith("-"):
            option = words[i][0]
            value, known = words[i + 1] if i + 1 < len(words) else ("", True)
            if option == "-C":
                self.cwd = os.path.join(self.cwd or "/", value) if known else None
            if option == "-c":
                if value.lower().startswith("alias."):
                    raise Blocked("this hides a git command behind an alias. Write the command out.")
                self.note_config(value)
            i += 2 if option in ("-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env") else 1
        if i >= len(words):
            return
        (name, known), rest = words[i], words[i + 1 :]
        values = [value for value, _ in rest]
        if name in ("push", "send-pack") or not known:
            self.check_push(rest)
        elif name in ("add", "stage"):
            self.check_add(rest)
        elif name == "commit":
            staged = self.git("diff", "--cached", "--name-only", "--diff-filter=ACMRT") or ""
            edited = self.git("diff", "--name-only", "--diff-filter=ACMRT") or ""
            everything = any(re.fullmatch(r"--all|-[b-zA-Z]*a[a-zA-Z]*", value) for value in values)
            self.refuse_private(staged.splitlines() + (edited.splitlines() if everything else []))
        elif name == "config":
            for value in values:
                self.note_config(value)
        elif name in ("switch", "checkout"):
            self.follow_switch(rest)
        elif name == "branch" and any(value in ("-m", "-M", "--move") for value in values):
            self.branches = [values[-1] if rest[-1][1] else None]
        elif depth < 3:
            alias = self.git("config", "--get", "alias." + name)
            if alias and alias.startswith("!"):
                self.check(alias[1:] + " " + " ".join(values))
            elif alias:
                self.check_git_here([(value, True) for value in alias.split()] + rest, depth + 1)

    def note_config(self, value):
        if re.match(r"(push\.default|remote\.[^=]*\.(push|mirror))\b", value, re.I):
            self.push_config = True

    def follow_switch(self, rest):
        before = self.current_branches()
        for i, (value, _) in enumerate(rest[:-1]):
            if value in ("-c", "-C", "-b", "-B", "--create", "--force-create", "--orphan"):
                target, known = rest[i + 1]
                self.branches, self.doubt = [target if known else None], before
                return
        names = [word for word in rest if word[0] == "-" or not word[0].startswith("-")]
        if len(names) != 1 or any(value == "--" for value, _ in rest):
            return  # it restores files
        target, known = names[0]
        if target == "-":
            target = self.git("rev-parse", "--abbrev-ref", "@{-1}")
        elif known and not any(
            self.git("show-ref", "--verify", "--quiet", ref + target) is not None
            for ref in ("refs/heads/", "refs/remotes/origin/")
        ):
            return  # a file, or a branch that does not exist
        self.branches, self.doubt = [target if known else None], before

    def check_push(self, words):
        refs, skip = [], False
        delete = named_repo = False
        for value, known in words:
            if skip:
                skip = False
            elif value.startswith("--"):
                skip = value in ("--push-option", "--repo", "--receive-pack", "--exec")
                named_repo = named_repo or value.startswith("--repo")
                delete = delete or value.startswith("--de")
                if value.startswith("--for"):
                    raise Blocked("force push. It can erase work that others already have.")
                if value.startswith(("--mi", "--al", "--br")):
                    raise Blocked("this pushes every branch, main included. Name the one branch to push.")
            elif value.startswith("-") and len(value) > 1:
                flags = value[1:].split("o")[0]
                skip = value.endswith("o")
                delete = delete or "d" in flags
                if "f" in flags:
                    raise Blocked("force push. It can erase work that others already have.")
            elif not known and not self.inside_script:
                raise Blocked("the guard cannot tell what `%s` is. Write the remote and the branch out." % value)
            else:
                refs.append(value)
        remote = refs[0] if refs and not named_repo else "origin"
        refs = refs if named_repo else refs[1:]
        if not refs:
            if self.push_config or self.git("config", "--get", "push.default") == "matching":
                raise Blocked("the git config decides what this pushes. Name the branch to push.")
            refs = (self.git("config", "--get-all", "remote.%s.push" % remote) or "").split() or ["HEAD"]
        for ref in refs:
            self.check_ref(ref, delete)
            if not delete:
                source = ref.lstrip("+").split(":")[0] or "HEAD"
                added = self.git("log", "--format=", "--name-only", "--no-renames", "--diff-filter=AM", source, "--not", "--remotes")
                self.refuse_private((added or "").splitlines())

    def check_ref(self, ref, delete):
        if ref.startswith("+"):
            raise Blocked("force push (the + before the branch). It can erase work that others already have.")
        source, colon, target = ref.partition(":")
        target = target if colon else source
        if colon and not target or "*" in target:
            raise Blocked("this can push main. Name the one branch to push.")
        targets = [target]
        if target in ("HEAD", "@"):
            targets = self.current_branches()
            if None in targets and not self.inside_script:
                raise Blocked("the guard cannot tell the current branch. Write the branch name out.")
            for branch in [branch for branch in targets if branch]:
                upstream = self.git("rev-parse", "--abbrev-ref", "%s@{push}" % branch)
                if upstream and upstream.endswith("/" + MAIN) and not delete:
                    targets = targets + [MAIN]
        if any(re.sub(r"^(refs/)?heads/", "", name or "") == MAIN for name in targets):
            raise Blocked("this pushes to main. Changes reach main only through a pull request that the user merges.")

    def check_add(self, words):
        values = [value for value, _ in words]
        self.refuse_private(values)
        all_known = all(known for _, known in words)
        forced = any(value == "--force" or re.fullmatch(r"-[a-zA-Z]*f[a-zA-Z]*", value) for value in values)
        if forced and not all_known and not self.inside_script:
            raise Blocked("the guard cannot tell what this adds by force. Write the paths out.")
        if all_known and not any(value in ("-p", "-i", "-e", "--patch") for value in values):
            listed = self.git("add", "--dry-run", *values) or ""
            self.refuse_private(re.findall(r"^add '(.*)'$", listed, re.M))

    def refuse_private(self, paths):
        for path in paths:
            if is_private(path):
                raise Blocked("`%s` is private and must never be committed." % path)

    # GitHub

    def check_gh(self, values):
        found = positionals(values, ("-R", "--repo", "--hostname"))
        if found[:2] == ["pr", "merge"]:
            raise Blocked("only the user merges pull requests.")
        if found[:2] == ["alias", "set"] and "merge" in " ".join(found):
            raise Blocked("this hides a merge behind an alias.")
        if found[:1] == ["api"]:
            options = ("-X", "--method", "-f", "-F", "--field", "--raw-field", "-H", "--header", "--input", "-q", "--jq",
                       "-t", "--template", "--cache", "--hostname", "-p", "--preview")  # fmt: skip
            sends = any(re.match(r"-f|-F|--field|--raw-field|--input", value) for value in values)
            self.check_api(values, positionals(values, options)[1:2], "POST" if sends else "GET")

    def check_curl(self, values):
        urls = [value for value in values if "api.github.com" in value]
        if not urls:
            return
        method = "GET"
        if any(re.match(r"-d|-F|--data|--form|--json", value) for value in values):
            method = "POST"
        if any(re.match(r"-T|--upload-file", value) for value in values):
            method = "PUT"
        if any(value in ("-G", "--get") for value in values):
            method = "GET"
        self.check_api(values, urls, method)

    def check_api(self, values, endpoints, method):
        for i, value in enumerate(values):
            named = re.fullmatch(r"(?:-X|--method|--request)(?:=?(\w+))?", value)
            if named:
                method = named.group(1) or "".join(values[i + 1 : i + 2])
        if method.upper() != "GET":
            for endpoint in endpoints:
                if re.search(r"pulls/[^/\s]+/merge\b|/merges\b|git/refs/heads/main\b|/contents/", endpoint):
                    raise Blocked("this changes main through the API. Only the user merges.")
        if MERGE_MUTATIONS.search(" ".join(values)):
            raise Blocked("this merges through the API. Only the user merges.")


def main():
    try:
        call = json.load(sys.stdin)
        given = call["tool_input"]
        command = given.get("command")
        if command is None and call.get("tool_name") != "Bash":
            return 0
        # A terminal tab stays wherever earlier commands left it, so its folder is not known.
        cwd = None if given.get("tab_id") else given.get("cwd") or call.get("cwd") or os.getcwd()
        Guard(cwd).run(command)
    except Blocked as reason:
        print("Blocked by .claude/hooks/guard.sh: %s" % reason, file=sys.stderr)
        return 2
    except Exception as error:  # fail closed
        print("Blocked: the guard could not read this command (%r). Make it simpler." % error, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
