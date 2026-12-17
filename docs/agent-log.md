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

## 2026-12-17: "it cannot be seen" was wrong

- **What went wrong:** the agent told the project owner that the real reschedule screen could only be seen with a paid booking, and wrote that in the notes. It had not checked the App Store screenshots, the company's YouTube channel or the pro help center. All three are public, and the video shows the exact screen.
- **How it was caught:** the project owner asked whether there was anywhere else to look.
- **What it also exposed:** a finding that rested on the customer help center alone (unanswered reschedule requests expire) is contradicted by the pro help center (they are accepted automatically). The finding was rewritten.
- **What changed:** before marking something "unverified", check store listings, official videos and the help center of every role. On a two-sided product, check a policy on both sides before calling it a finding.

## 2026-12-17: a pre-push check that could not stop the push

- **What went wrong:** before pushing a branch, the agent scanned it for private terms and relied on `set -e` to stop if anything matched. The scan did report matches, and the push went ahead anyway. In the agent's shell, `set -e` has no effect.
- **How it was caught:** the agent read the output after the push. The matches were false positives: the pattern also matched part of the public account name. A second scan with an exact pattern, first shown to fail on a term that exists, found nothing private.
- **What changed:** a check that must block runs as its own script with an explicit exit code, and is seen failing before it is trusted. The Phase 1 guard hook has to cover this case, because a check inside a longer command is easy to skip by accident.
