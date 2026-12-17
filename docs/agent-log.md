# Agent log

What the agents got wrong, how it was caught, and what changed. Newest entry last.

## 2026-12-17: a name check that could only say "exists"

- **What went wrong:** to see whether candidate repo names were free, the agent looked for a `/` in the output of `gh api`. On a 404, `gh` prints the error body to stdout, and that body contains a URL, so every free name was reported as taken.
- **How it was caught:** all three names came back as "exists", which was implausible. The agent re-ran the check using exit codes, with a repo known to exist as a control. The control was found and the three names returned 404.
- **What changed:** checks use exit codes rather than matching on output, and include one case where the answer is already known.

## 2026-12-17: a keyword count that looked precise and was not

- **What went wrong:** the agent counted review complaints with a keyword rule. On the 110 reviews it had also coded by hand, the rule missed 6 of 59 reliability complaints and flagged 5 that the manual coding had not.
- **How it was caught:** by comparing the rule with the manual coding, review by review, before using either number.
- **What changed:** the notes lead with the hand-coded counts and publish the rule's error next to its result. The manual coding has limits too: the agent read only the opening of each review, and nobody else has checked the labels.
