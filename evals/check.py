#!/usr/bin/env python3
"""Plain assertions on what the skills produce. Exit 0 when every check passes, 1 otherwise.

  python3 evals/check.py plan <plan.md> <ticket.md>   a plan from analyze-ticket
  python3 evals/check.py review <review.md>           a review comment from review-pr
  python3 evals/check.py skills                       the skill and agent files themselves
  python3 evals/check.py selftest                     good fixtures pass, bad fixtures fail
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = ROOT / "evals" / "fixtures"
SKILLS = ["analyze-ticket", "implement", "verify-api", "verify-ui", "review-pr", "commit", "push", "dev-workflow"]
AGENTS = {
    "planner": "read-only",
    "api-implementer": "writer",
    "mobile-implementer": "writer",
    "reviewer-correctness": "read-only",
    "reviewer-architecture": "read-only",
    "reviewer-integration": "read-only",
}
WRITE_TOOLS = {"Edit", "Write", "NotebookEdit", "Bash"}
TEMPLATE_HEADINGS = ["Summary", "How it was verified", "Analytics", "Review", "Risks and rollback", "Timeline"]


def sections(text, level="##"):
    """Map each heading of the given level (lowercased) to the text under it."""
    found, current = {}, None
    for line in text.splitlines():
        match = re.match(rf"^{level} (.+?)\s*$", line)
        if match:
            current = match.group(1).strip().lower()
            found[current] = []
        elif current is not None:
            found[current].append(line)
    return {name: "\n".join(lines) for name, lines in found.items()}


def bullets(text):
    return [b.strip() for b in re.findall(r"^\s*- (.+)$", text, re.M) if b.strip()]


def ticket_criteria(text):
    """The numbers of the ticket's acceptance criteria."""
    match = re.search(r"(?:\*\*|#+ )Acceptance criteria(?:\*\*)?\s*\n(.*?)(?=\n\*\*|\n#|\Z)", text, re.S | re.I)
    return re.findall(r"^(\d+)\. ", match.group(1), re.M) if match else []


def table_rows(text):
    rows = []
    for line in text.splitlines():
        if not line.strip().startswith("|") or re.match(r"^\|[\s:|-]+\|$", line.strip()):
            continue
        rows.append([cell.strip() for cell in line.strip().strip("|").split("|")])
    return rows[1:]  # without the header


def check_plan(plan_path, ticket_path):
    errors = []
    text = Path(plan_path).read_text()
    start = text.find("# Plan for")
    if start < 0:
        return ["no '# Plan for' heading"]
    text = text[start:]
    if not re.search(r"^Status: (waiting for approval|approved\b)", text, re.M | re.I):
        errors.append("no 'Status: waiting for approval' (or 'Status: approved ...') line")
    parts = sections(text)
    for name in ["unknowns", "risks", "steps", "files to touch", "tests to write", "acceptance criteria"]:
        if name not in parts:
            errors.append(f"missing section '## {name}'")
    if "risks" in parts and not bullets(parts["risks"]):
        errors.append("risks: no risk listed")
    if "unknowns" in parts and not bullets(parts["unknowns"]):
        errors.append("unknowns: empty (write '- None.' if there are none)")

    steps = set(re.findall(r"^(\d+)\. ", parts.get("steps", ""), re.M))
    if "steps" in parts and not steps:
        errors.append("steps: no numbered step")

    files = re.findall(r"`([^`\s]+/[^`\s]*)`", parts.get("files to touch", ""))
    if "files to touch" in parts and not files:
        errors.append("files to touch: no path")
    for path in files:
        parts_of = path.split("/")
        top = parts_of[0] if parts_of[0] != "apps" else "/".join(parts_of[:2])
        if not (ROOT / top).is_dir():
            errors.append(f"files to touch: '{path}' is under '{top}', which does not exist")

    tests = [b for b in bullets(parts.get("tests to write", "")) if re.search(r"`[^`]*test[^`]*`", b, re.I)]
    if "tests to write" in parts and not tests:
        errors.append("tests to write: no test file listed")

    criteria = ticket_criteria(Path(ticket_path).read_text())
    if not criteria:
        errors.append(f"ticket {ticket_path}: no numbered acceptance criteria found")
    rows = {row[0]: row for row in table_rows(parts.get("acceptance criteria", "")) if row}
    for number in criteria:
        row = rows.get(number)
        if row is None:
            errors.append(f"criterion {number}: not in the acceptance criteria table")
            continue
        mapped = re.findall(r"\d+", row[1]) if len(row) > 1 else []
        if not mapped:
            errors.append(f"criterion {number}: mapped to no step")
        for step in mapped:
            if step not in steps:
                errors.append(f"criterion {number}: step {step} does not exist")
        if len(row) < 3 or not row[2]:
            errors.append(f"criterion {number}: no test")
    return errors


def check_review(path):
    errors = []
    parts = sections(Path(path).read_text())
    for name in ["confirmed", "dismissed", "fixes applied"]:
        if name not in parts:
            errors.append(f"missing section '## {name}'")
    confirmed = sections(parts.get("confirmed", ""), "###")
    for severity in ["high", "medium", "low"]:
        if severity not in confirmed:
            errors.append(f"confirmed: missing '### {severity.title()}'")
    for severity, body in confirmed.items():
        for item in bullets(body):
            if item.rstrip(".").lower() == "none":
                continue
            if not re.search(r"`[^`]+:\d+`", item):
                errors.append(f"confirmed {severity}: no `file:line` in '{item[:60]}'")
            if "Failure:" not in item:
                errors.append(f"confirmed {severity}: no 'Failure:' in '{item[:60]}'")
    for item in bullets(parts.get("dismissed", "")):
        if item.rstrip(".").lower() == "none":
            continue
        if "Reason:" not in item:
            errors.append(f"dismissed: no 'Reason:' in '{item[:60]}'")
    return errors


def frontmatter(text):
    match = re.match(r"^---\n(.*?)\n---\n", text, re.S)
    if not match:
        return None
    return dict(re.findall(r"^(\w+):\s*(.+)$", match.group(1), re.M))


def check_skills():
    errors = []
    for name in SKILLS:
        path = ROOT / ".claude" / "skills" / name / "SKILL.md"
        if not path.is_file():
            errors.append(f"skill {name}: {path.relative_to(ROOT)} is missing")
            continue
        text = path.read_text()
        meta = frontmatter(text) or {}
        if meta.get("name") != name:
            errors.append(f"skill {name}: frontmatter name is {meta.get('name')!r}")
        if not meta.get("description"):
            errors.append(f"skill {name}: no description")
        if "## Inputs" not in text:
            errors.append(f"skill {name}: no '## Inputs'")
        if not re.search(r"^## Outputs?\b", text, re.M):
            errors.append(f"skill {name}: no '## Outputs'")
        if "## Stop conditions" not in text:
            errors.append(f"skill {name}: no '## Stop conditions'")
    workflow = ROOT / ".claude" / "skills" / "dev-workflow" / "SKILL.md"
    if workflow.is_file():
        for name in SKILLS[:-1]:
            if f"`{name}" not in workflow.read_text():
                errors.append(f"dev-workflow: does not run `{name}`")
    for name, kind in AGENTS.items():
        path = ROOT / ".claude" / "agents" / f"{name}.md"
        if not path.is_file():
            errors.append(f"agent {name}: {path.relative_to(ROOT)} is missing")
            continue
        meta = frontmatter(path.read_text()) or {}
        if meta.get("name") != name:
            errors.append(f"agent {name}: frontmatter name is {meta.get('name')!r}")
        tools = {t.strip() for t in meta.get("tools", "").split(",") if t.strip()}
        if not tools:
            errors.append(f"agent {name}: no tools list")
        if kind == "read-only" and tools & WRITE_TOOLS:
            errors.append(f"agent {name}: read-only but has {sorted(tools & WRITE_TOOLS)}")
    template = ROOT / ".github" / "pull_request_template.md"
    headings = set(sections(template.read_text()).keys()) if template.is_file() else set()
    for heading in TEMPLATE_HEADINGS:
        if heading.lower() not in headings:
            errors.append(f"PR template: no '## {heading}'")
    return errors


def report(label, errors):
    print(f"{'PASS' if not errors else 'FAIL'}: {label}")
    for error in errors:
        print(f"  - {error}")
    return not errors


def selftest():
    ticket = FIXTURES / "ticket.md"
    cases = [
        ("good plan passes", check_plan(FIXTURES / "plan-good.md", ticket), True),
        ("bad plan fails", check_plan(FIXTURES / "plan-bad.md", ticket), False),
        ("good review passes", check_review(FIXTURES / "review-good.md"), True),
        ("bad review fails", check_review(FIXTURES / "review-bad.md"), False),
        ("skills and agents are complete", check_skills(), True),
    ]
    ok = True
    for label, errors, should_pass in cases:
        passed = not errors
        right = passed == should_pass
        ok &= right
        print(f"{'ok  ' if right else 'WRONG'} {label}: {'passed' if passed else f'failed with {len(errors)}'}")
        if not right or not should_pass:
            for error in errors:
                print(f"       - {error}")
    return ok


def main(argv):
    if len(argv) == 3 and argv[0] == "plan":
        return report(f"plan {argv[1]}", check_plan(argv[1], argv[2]))
    if len(argv) == 2 and argv[0] == "review":
        return report(f"review {argv[1]}", check_review(argv[1]))
    if argv == ["skills"]:
        return report("skills and agents", check_skills())
    if argv == ["selftest"]:
        return selftest()
    print(__doc__, file=sys.stderr)
    return False


if __name__ == "__main__":
    sys.exit(0 if main(sys.argv[1:]) else 1)
