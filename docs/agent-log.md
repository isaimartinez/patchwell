# Agent log

What the agents got wrong, how it was caught, and what changed. Newest entry last.

## 2026-12-17: a name check that could only say "exists"

- **What went wrong:** to see whether candidate repo names were free, the agent looked for a `/` in the output of `gh api`. On a 404, `gh` prints the error body to stdout, and that body contains a URL, so every free name was reported as taken.
- **How it was caught:** all three names came back as "exists", which was implausible. The agent re-ran the check using exit codes, with a repo known to exist as a control. The control was found and the three names returned 404.
- **What changed:** checks use exit codes rather than matching on output, and include one case where the answer is already known.
