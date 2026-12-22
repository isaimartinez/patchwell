# Deploy

The public demo runs on AWS, in the project owner's account in `us-east-2` (Ohio), and deploys from GitHub on every merge to `main`. The infrastructure is AWS CDK code in TypeScript, in `infra/`. Nothing in AWS is changed by hand except the one-time setup below.

Live: [Patchwell](https://d3gc0wngwd1lhq.cloudfront.net) and [Quillmoor](https://d1x71gmjllnqw0.cloudfront.net). The first deploy and its checks are in [docs/evidence/deploy.md](evidence/deploy.md).

## What runs where

```mermaid
flowchart LR
    V[Visitor] -->|HTTPS| CF["CloudFront, one address per brand"]
    CF -->|"/*"| S3[("S3: that brand's web build")]
    CF -->|"/api/*, no cache"| ALB["Load balancer, CloudFront only"]
    ALB --> T
    subgraph T["One Fargate task, ARM"]
        W["web: FrankenPHP + Laravel"]
        SC["scheduler: schedule:work"]
        Q["queue: queue:work"]
    end
    T --> DB[("RDS PostgreSQL 17, no internet route")]
    T -.-> SM["Secrets Manager: APP_KEY, database"]
    T -.-> L["CloudWatch Logs, 7 days"]
```

| Part | Choice | Why |
| --- | --- | --- |
| Web app | `expo export --platform web` once per brand, in a private S3 bucket behind CloudFront | One address per brand, HTTPS on `*.cloudfront.net` with no domain to buy |
| `/howto` | [`docs/howto/`](howto/index.html), one static page and its images, copied into each brand's web build | How the project was built, on the same address as the demo. The page's fonts come from Google Fonts |
| API address | The same CloudFront distribution sends `/api/*` to the load balancer | The app calls `/api/v1` on its own origin, so the browser makes no cross-origin request. The API's CORS setting stays as it is for local runs and native apps |
| API | One Fargate task, 0.5 vCPU and 1 GB, ARM, with three containers from one image (`apps/api/Dockerfile`) | `web` migrates on start and serves. `scheduler` runs `patchwell:proposal-deadlines` every minute (#18: the reminder and the expiry, only while `PATCHWELL_PROPOSAL_EXPIRY` is on), `patchwell:check-booked` daily at 08:30 UTC (#18: reports any day whose `booked` differs from its visits and holds) and the nightly reset. `queue` is ready for queued jobs. Its worker exits every hour, and ECS restarts only that container |
| Database | RDS PostgreSQL 17, `db.t4g.micro`, 20 GB, encrypted, one day of backups, in subnets with no route to the internet | Only the task's security group reaches it |
| Network | No NAT gateway | It would cost more than everything else. The task has a public address for pulling its image and calling the model, and accepts traffic only from the load balancer |
| Load balancer | Accepts only CloudFront's origin-facing addresses, an AWS-managed prefix list | The API cannot be reached around CloudFront |

## Cost

Prices read on AWS's pages on 2026-12-17, for `us-east-1`. The demo runs in `us-east-2`, assumed to cost the same (unverified). Figures marked "unverified" were not on a page that loaded.

| Item | Per month |
| --- | --- |
| Fargate, 0.5 vCPU and 1 GB, ARM, always on | about $14 |
| Application Load Balancer | about $16, plus capacity units (small at demo traffic) |
| RDS `db.t4g.micro`, 20 GB gp3 | about $12 plus storage (unverified) |
| Public IPv4 addresses (the load balancer's and the task's) | a few dollars (unverified) |
| Secrets Manager, two secrets | about $0.80 |
| CloudFront, S3, CloudFront Functions | inside the always-free tier at demo traffic |
| **Total** | **about $45 to $55** |

A new AWS account gets $100 in credits, plus up to $100 more for trying services, which covers about two months. When the credits run out the account is billed at the rates above. The owner keeps a monthly budget with alerts in the AWS console. The model API key has its own spend limit in the Anthropic Console.

## First setup (the owner, once)

Agents never create accounts, keys or roles. These steps are the owner's.

1. Create the AWS account and a monthly budget with alerts.
2. In the AWS console, open CloudShell in `us-east-2` and run:

   ```bash
   git clone https://github.com/isaimartinez/patchwell.git && cd patchwell
   npx -y aws-cdk@2.1151.0 bootstrap "aws://$(aws sts get-caller-identity --query Account --output text)/us-east-2"
   aws cloudformation deploy --region us-east-2 --stack-name patchwell-github \
     --template-file infra/bootstrap/github-deploy-role.yaml --capabilities CAPABILITY_NAMED_IAM
   aws cloudformation describe-stacks --region us-east-2 --stack-name patchwell-github \
     --query "Stacks[0].Outputs[?OutputKey=='DeployRoleArn'].OutputValue" --output text
   ```

   Why Ohio: a new account on AWS's free plan belongs to a "project" with one selected Region, and AWS's own service control policy denies the others. In this account `cloudformation:ListStacks` and `ssm:GetParameter` were denied in `us-east-1` and allowed in `us-east-2`, the project's Region (checked in CloudShell on 2026-12-18).

   `infra/bootstrap/github-deploy-role.yaml` creates GitHub's OIDC provider and the role `patchwell-github-deploy`. Only a workflow job in the repository's `production` environment can assume it (the trust policy accepts GitHub's OIDC subject in both forms, `repo:owner/name:…` and the immutable `repo:owner@id/name@id:…` this repository uses), and it can only assume the roles `cdk bootstrap` made. No AWS key is stored anywhere.
3. In GitHub, Settings → Environments → New environment `production`:
   - Deployment branches: `main` only. For the very first deploy, checked before its pull request merges, also allow the branch that pull request names, and remove it after the merge.
   - Environment variable `AWS_DEPLOY_ROLE_ARN`: the ARN printed in step 2.
4. For the scheduling assistant (#16): create the model API key with a spend limit, store it in AWS Systems Manager Parameter Store as a `SecureString` named `/patchwell/model-api-key`, and add the environment variable `PATCHWELL_MODEL_KEY_PARAMETER` = `/patchwell/model-api-key`. The task reads it as `ANTHROPIC_API_KEY`, and the assistant's switch, `PATCHWELL_SCHEDULING_ASSISTANT`, is `true` only when that variable is set. Without it the task has no model key and the assistant stays off. To turn the assistant off live, remove the variable and run the deploy again. Done by the owner on 2026-12-20: the key stored and the variable added. #54's deploy turned the assistant on live, and it answered over HTTP that day ([evidence](evidence/16/live.md)).

| Name | Where | Secret? |
| --- | --- | --- |
| `AWS_DEPLOY_ROLE_ARN` | GitHub, `production` environment variable | No |
| `PATCHWELL_MODEL_KEY_PARAMETER` | GitHub, `production` environment variable | No, it is the parameter's name |
| `/patchwell/model-api-key` | AWS Parameter Store, SecureString | Yes. The owner types it in the console |
| `APP_KEY`, database password | AWS Secrets Manager, generated by `cdk deploy` | Yes. Nobody types them |

## How a deploy works

`.github/workflows/deploy.yml`:

1. On every pull request: build the API image on an ARM runner, start it against PostgreSQL as in production, sign in as the seeded customer and list visits (`scripts/deploy-smoke.sh`), check that the scheduler lists the nightly reset and that an error shows no stack trace. Type-check, test and synthesize `infra/`. Build the web app once per brand in `PATCHWELL_BRANDS` with `EXPO_PUBLIC_API_URL=/api/v1`.
2. On a merge to `main` (or a manual run allowed by the `production` environment): the same checks and web build, and then the `Deploy to AWS` job takes that build, assumes the deploy role through OIDC, and runs `cdk deploy`. CDK builds and pushes the image, updates the task and uploads each web build. Then the smoke script runs against the live address.

With two merges close together, the newer one wins (#71):

| The older run is | What happens to it |
| --- | --- |
| Checking or building | Cancelled at once |
| Waiting for another deploy to finish | It may still run first. If the newer one reaches the wait before that, the older one is dropped |
| Changing AWS | It finishes, and the newer one goes next. Cutting it would leave CloudFormation working on its own, with nobody to check the result |

A cancelled run shows as cancelled on its commit. That is not a failure: the newer commit has its changes.

ECS starts the new task before it stops the old one. The new `web` container runs `migrate --force --isolated`, so two tasks never migrate at once. If the new task never becomes healthy, ECS rolls back to the last task that was.

## The demo stays clean

- The `web` container seeds an empty database on its first start (`patchwell:demo-reset --if-empty`).
- Every night at 03:00 in Mexico City (09:00 UTC) the scheduler runs `patchwell:demo-reset`: every table is dropped, migrated and seeded again, so visitors' changes go away and the seeded proposal is never older than a day. Signed-in visitors get a 401 and sign in again.
- The command refuses to run unless `PATCHWELL_DEMO_RESET=true`, which only the deployed task sets.
- The seeded people are in the README, not in this document.

## Safety for a public link

- `APP_DEBUG=false` and `APP_ENV=production`. Errors are `application/problem+json` with a code and no message (design, section 7), and the pull request check fails if an error body shows a trace.
- Rate limits from section 11 of the design: 60 reads and 20 changes a minute per user, and 5 sign-ins a minute per email and address. The address is the visitor's, read from `CloudFront-Viewer-Address` (`App\Http\Middleware\UseViewerAddress`). `X-Forwarded-For` is never trusted, because a visitor can write it. A forged `CloudFront-Viewer-Address` was checked on the live site and did not change the address counted ([evidence](evidence/deploy.md)). The assistant has its own limits per user (#16).
- The scheduling assistant is on live only because the model key is set (step 4), and only for the seeded customer who has its flag, Morgan on Patchwell. The key has its own spend limit.
- Secrets live in Secrets Manager and Parameter Store and reach the task as secrets, never as plain environment values (`infra/test/patchwell-stack.test.ts` checks it). Logs go to CloudWatch at `info` level and are kept 7 days.

## Rollback

| What | How |
| --- | --- |
| A deploy whose task never gets healthy | Nothing to do. The ECS circuit breaker puts the last healthy task back, and CloudFormation rolls back a failed stack update |
| A bad change that deployed fine | Revert its pull request on GitHub. The owner merges the revert, and the deploy puts the previous code back |
| Faster, without a deploy | In CloudShell: `aws ecs update-service --cluster <ClusterName> --service <ServiceName> --task-definition <previous revision>`. The names are in the stack's outputs. The next merge to `main` replaces it |
| The assistant misbehaves | Turn its flag off (#16's switch). The buttons keep working |
| A bad nightly reset | Run it again: `aws ecs execute-command --cluster <ClusterName> --task <task id> --container web --interactive --command "php artisan patchwell:demo-reset"` |

Database migrations only add tables and columns (design, section 13), so the previous code still runs on the newer schema.

## Logs and access

- Logs: CloudWatch log group in the stack output `LogGroup`, one stream prefix per container (`web`, `scheduler`, `queue`).
- A shell in the running task: `aws ecs execute-command ... --container web --interactive --command sh` from CloudShell.

## Brands

Each brand in `PATCHWELL_BRANDS` (`.github/workflows/deploy.yml`) gets its own CloudFront address, printed as a stack output: today `patchwell` and `quillmoor`, the folders in `apps/mobile/brands/`. To add one, add its folder (#14) and its id there. The next deploy creates its bucket and address. All brands share one API and one database, and the API only finds people of the build's brand.

## Taking it down

`npx cdk destroy Patchwell` from `infra/` in CloudShell. RDS leaves a final snapshot, which the owner deletes by hand if it is not wanted. The `patchwell-github` stack and the `CDKToolkit` stack are deleted separately.
