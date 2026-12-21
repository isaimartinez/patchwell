# Evidence: the public demo on AWS

Checked on 2026-12-18 against the first deploy, from the branch `claude/deploy-f62573` before its pull request merged.

| Brand | URL |
| --- | --- |
| Patchwell | https://d3gc0wngwd1lhq.cloudfront.net |
| Quillmoor | https://d1x71gmjllnqw0.cloudfront.net |

## The deploy

GitHub Actions run [50362621779](https://github.com/isaimartinez/patchwell/actions/runs/50362621779), attempt 2: "Infra checks", "API image" and "Deploy to AWS" all succeeded. The deploy job assumed `patchwell-github-deploy` through OIDC, ran `cdk deploy Patchwell` in `us-east-2` (the whole job took about 13 minutes), and then its live smoke printed:

```
SMOKE OK: signed in as morgan@patchwell.test (patchwell) and listed 6 visits at https://d3gc0wngwd1lhq.cloudfront.net/api/v1
SMOKE OK: signed in as rowan@quillmoor.test (quillmoor) and listed 6 visits at https://d1x71gmjllnqw0.cloudfront.net/api/v1
```

The two failed attempts before it, and why, are in `docs/agent-log.md` (the Region, then the OIDC subject).

## HTTP checks with curl

| Check | Result | Pass |
| --- | --- | --- |
| `GET /` | 200 `text/html` | Yes |
| `GET /visits/1`, a deep link of the app | 200 `text/html` (the SPA rewrite) | Yes |
| Security headers on `/` | `strict-transport-security: max-age=31536000`, `x-frame-options: SAMEORIGIN`, `x-content-type-options: nosniff` | Yes |
| `http://` | 301 to `https://` | Yes |
| `GET /api/v1/nothing-here` | 404 `{"type":"urn:patchwell:problem:not_found","title":"Not found.","status":404,"code":"not_found"}`, no trace | Yes |
| Sign in as Morgan, `GET /api/v1/visits` | 6 visits; the one on December 23 has a pending proposal with two options | Yes |
| `POST /api/v1/proposals/{id}/accept` with an `Idempotency-Key` and the first option | 200, visit `scheduled` on 2026-12-25, `last_move` from December 23 | Yes |
| The same request again, same key | 200, the same body, `idempotent-replayed: true` | Yes |
| Six sign-ins in a row from one address | `201 201 201 201 201 429` | Yes |
| Three more with forged `CloudFront-Viewer-Address` and `X-Forwarded-For` headers | `429 429 429`: the limit still counts the real address | Yes |

The last row answers an open question: a `CloudFront-Viewer-Address` header sent by the viewer did not change the address the API counted (the sign-in limit counts by brand, email and address, so a fresh address would have got a 201), so it cannot be used to get round the rate limits.

## The app in a browser

In the desktop app's built-in browser:

1. Patchwell, "Continue as Morgan, customer": the visit list, with the December 23 visit now on Friday, December 25 after the API check above. ![Morgan's visits](deploy/patchwell-visits.jpg)
2. Quillmoor, "Continue as Rowan, customer": the December 23 visit shows "Waiting for you". Opened, it shows Avery's reason and two dates. ![The proposal](deploy/quillmoor-proposal.jpg)
3. Picked Saturday, December 26 and pressed "Move to Saturday, December 26": "Done. Avery is coming Saturday, December 26.", Confirmed. ![Moved](deploy/quillmoor-moved.jpg)

## Not checked

- **The scheduler and the queue containers on AWS.** The deployment succeeded, and the image check in CI shows `patchwell:demo-reset` scheduled at `0 9 * * *`, but their logs in CloudWatch were not read. The first nightly reset is due at 09:00 UTC on 2026-12-19: unverified.
- **The assistant (#16).** On 2026-12-18 its flag was off and no model key was set, so it was not tried here. #54's deploy turned it on live on 2026-12-20, and it was checked over HTTP that day in [`16/live.md`](16/live.md).
- **The monthly cost.** The estimate in `docs/deploy.md` is from price pages, not from a bill.
- **iOS and Android** against the live API.
