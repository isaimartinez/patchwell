# Skill evals

The skills in `.claude/skills/` are code, so they have tests.

```bash
evals/run.sh --static   # no model: the checkers on fixed fixtures, and the skill files. The gate and CI run this
evals/run.sh            # also runs analyze-ticket headless on the fixture ticket. Needs `claude auth login`
```

| Check | What it asserts |
| --- | --- |
| `check.py plan` | The plan from `analyze-ticket` has the status line, unknowns, risks, numbered steps, files under folders that exist, test files, and every acceptance criterion of the ticket mapped to a step that exists and to a test. |
| `run.sh` | `analyze-ticket` changed no file while it ran, although it was allowed to edit. Ignored files are not covered. |
| `check.py review` | The comment from `review-pr` separates confirmed findings, by severity and each with a failure, from dismissed ones, each with a reason. |
| `check.py skills` | Every skill names its inputs, outputs and stop conditions, `dev-workflow` runs every other skill, the read-only agents have no edit or shell tools, and the PR template has the sections `push` fills. |
| `check.py selftest` | The good fixtures pass and the bad ones fail. If a checker stops catching a bad fixture, the selftest fails. |

`analyze-ticket` and `review-pr` run the same checks on their own output before posting it.

`fixtures/ticket.md` is a fixed, fictional ticket. It is never built. `EVAL_CLAUDE=<command> evals/run.sh` replaces `claude`, which is how the run was seen failing on a bad plan without a model (`docs/agent-log.md`).
