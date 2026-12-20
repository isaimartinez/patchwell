# The scheduling assistant on the live demo (#16)

Checked on 2026-12-20 at about 22:40 UTC, after #54's deploy (run 50689280124 on `b68970d`: API image, infra checks and the deploy all passed). The checks were real HTTP calls to the Patchwell address, `https://d3gc0wngwd1lhq.cloudfront.net/api/v1`, signed in as the seeded customer Morgan. The app's screen was not opened: **unverified** live, though it is covered by `ui.md` and `ios.md`.

Before the deploy, the owner stored the model key in AWS Parameter Store as `/patchwell/model-api-key` (SecureString) and added the `production` environment variable `PATCHWELL_MODEL_KEY_PARAMETER`. Both were checked: the parameter with `aws ssm describe-parameters` in CloudShell, the variable with `gh api`.

| Step | Result |
| --- | --- |
| `GET /visits` | Four of Morgan's visits list `message_assistant`: December 21, 25 (with an open proposal), 26 and 30. |
| "Can you move it to the day after?" on the December 21 visit, which is looking for a pro and lists no `change_date` | Answered in about 4 s: "I can't move this visit here. Would you like me to connect you with a person who can help with the change to the day after?" No draft. This is right for a visit with no pro to move to. |
| The same message on the December 26 visit | Answered in about 6 s with a draft from Saturday, December 26 to Sunday, December 27 with Dana, the button "Move to Sunday" and "Nothing has changed yet." The reply: "The move is ready below, but nothing changes until you tap to confirm it." |
| `POST /change-drafts/{draft}/discard` | 200. The visit stays on December 26, so the demo was left as it was. The nightly reset removes the two messages. |

Two model calls, under a cent in all. The times are measured around each request from a laptop, not by the API.
