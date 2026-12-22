# The live API went down for over a minute, likely every hour (#71)

Found on 2026-12-21 while checking #82 on the live demo. All times are UTC.

## What was seen

| Time | What |
| --- | --- |
| 22:35:40 | The deploy of `79beb39` ends its update of the ECS service. It is the last one that replaced the API task: the logs of `3689bf7` and `842f3f2` show no change to the service or the task |
| 23:33:59 | The smoke check of `842f3f2` signs in on both brands |
| about 23:35 | Sign-in in the browser gets no answer, then a 504 |
| 23:35:49 to 23:36:10 | `GET /api/v1/visits` answers 504 twice, after 10 s each. Sign-in answers 503 on both brands |
| 23:36:17 to 23:36:49 | Six more requests, six 503 |
| 23:37:03 | 401 again, the right answer without a token |

#82 did not cause it: it changes nothing in `apps/api` or `infra`.

## The likely cause

- `apps/api/docker/entrypoint.sh` runs `queue:work --max-time=3600`, so the worker exits after an hour.
- `infra/lib/patchwell-stack.ts` marked every container `essential`. When an essential container exits, ECS stops the whole task, and the service runs only one.
- The outage came an hour after the task started.
- The same command with `--max-time=5`, run locally on an empty database, printed "Worker STOPPED Maximum run time exceeded" and exited with code 0 after 6 s.

AWS's own events and logs were not read, so the cause is inferred, not confirmed.

## The fix

The `queue` container gets an [ECS restart policy](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/container-restart-policy.html): ECS restarts that container alone, "without needing to replace the task". It covers any exit code, once the container has run for 60 s. `web` and `scheduler` stay as they were.

A test on the synthesized template was seen failing before the change ("its exit stops the whole task") and passes after it.

## After the deploy

#83's deploy finished updating the service at 00:38:02 on 2026-12-22. `GET /api/v1/visits` was asked every 5 s from 00:32:15 to 02:00:05, 979 times. Three failed, all between 00:37:10 and 00:37:42, while the deploy replaced the task: 502 and 504. After that none failed, past 01:37, when the next outage was due.

## Not checked

- The restart itself, in AWS's logs. That the API stayed up when the worker was due to exit is what was seen.
- An exit in the worker's first 60 s still stops the task.
