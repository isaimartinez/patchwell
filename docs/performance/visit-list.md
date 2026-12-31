# The visit list: a better query, then persistent connections

Measured on 2026-12-30 for #106. **Recommendation: persistent connections, on top of the query of #105. Not Octane.** Nothing here is turned on yet: that is its own ticket.

| `GET /visits`, 8 requests at once | Typical | p99 | Requests/s | CPU per request, API and PostgreSQL | API memory |
| --- | --- | --- | --- | --- | --- |
| Original | 56.4 ms | 85.2 ms | 144 | 27.5 ms | 65 MB |
| Query of #105 | 40.0 ms | 66.7 ms | 195 | 23.3 ms | 65 MB |
| **Query and persistent connections** | **24.6 ms** | **39.8 ms** | **321** | **13.9 ms** | **66 MB** |
| Query and Octane | 20.3 ms | 32.4 ms | 392 | 11.5 ms | 194 MB |

Every answer was a 200. "Typical" is the median, and p99 is the time that 99 of 100 requests beat.

## Why not Octane

The rule was written in [the plan](../plans/106-plan.md) before measuring: Octane only if its typical time and its p99, with 8 at once, are both at least 20% lower than with persistent connections, in every round. They were in one round of five.

| Round | Typical | p99 |
| --- | --- | --- |
| 1 | 27% lower | 26% lower |
| 2 | 16% lower | 14% lower |
| 3 | 15% lower | 13% lower |
| 4 | 17% lower | 14% lower |
| 5 | 15% lower | 12% lower |

The whole measurement ran a second time, from a clean copy, and says the same ([`second-run.txt`](results/second-run.txt)): 23.8 ms for persistent connections and 20.6 ms for Octane, and Octane's p99 was higher in two rounds of five.

Octane is faster. It also takes three times the memory, adds three packages, and keeps the whole application between requests, so any static value that new code leaves behind reaches the next person. Persistent connections are one line in `config/database.php`:

```php
'options' => [PDO::ATTR_PERSISTENT => true],
```

## Are they safe

Both passed everything below. Each check between requests ran on one worker, so that requests share it, and was seen failing on a leak made on purpose.

| Check | Persistent connections | Octane |
| --- | --- | --- |
| Same answers as the original: 1,064 at 18:00 UTC, 605 at 06:30 UTC, 32 while visits change | All the same | All the same |
| The API's own tests on PostgreSQL, 799 | 798 passed, 1 skipped | 798 passed, 1 skipped |
| Another person's data, a revoked token, a flag turned off, a stopped clock | Nothing left | Nothing left |
| A change cut in the middle by an exception, `exit`, no memory or a time limit | Rolled back, no lock left | Rolled back, no lock left |
| Connection settings and locks | Nothing left | Nothing left |
| PHP memory from 1,000 to 10,000 requests | 848 to 783 KB | 15.1 to 13.6 MB |

**What to keep in mind with persistent connections:** a setting (`SET ...`) or an advisory lock that code leaves on a connection does stay for the next request. That is what the leak on purpose showed. No code in `apps/api/app` does either today.

### Connections to PostgreSQL

| | Query alone | Persistent | Octane |
| --- | --- | --- | --- |
| Most with 8 at once | 8 | 8 | 8 |
| Most with 64 at once | 8 | 8 | 8 |
| 5 seconds after the load | 0 | 8 | 8 |
| The scheduler and the queue, together | 3 | 3 | 3 |

The number of PHP threads is the ceiling: 8 with four CPUs, and 2 with half a CPU on this machine. With the scheduler and the queue that is 11 at most, and 22 while a deploy runs two copies.

The live limit was not read: **unverified**. AWS sets it to [the instance's memory in bytes, divided by 9,531,392](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_Limits.html). A `db.t4g.micro` has 1 GiB, so it is 112 at most, and less in practice because AWS keeps part of that memory. `SHOW max_connections` on the live database gives the real one.

Over the limit, every option answers 500 to the requests that get no connection. With 8 threads and only 6 connections allowed, that was 51% of the answers for the query alone, 55% for persistent connections and 26% for Octane. All three answered every request again once the load went down to one at a time.

### When the database goes away

| 8 requests at once | Query alone | Persistent | Octane |
| --- | --- | --- | --- |
| The nightly reset, 2.6 to 3.6 s: failed requests | 77 | 161 | 13 |
| Failed after the reset ended | 0 | 0 | 0 |
| PostgreSQL restarted, three times: failed requests | 55, 69, 41 | 63, 39, 51 | 15, 21, 20 |
| Failed after PostgreSQL was back | 0, 0, 0 | 0, 0, 0 | 1, 4, 5 |

Requests fail while the tables or the server are not there, with any option. Octane's last failure came 0.85 s after PostgreSQL was back. The counts depend on how many requests each option sends in that time.

## With half a CPU

The live task has half a CPU and 1 GB for three processes. This is a shorter run, three rounds, with half a CPU for the web role alone. It is not the live server.

| `GET /visits`, half a CPU | One at a time, typical | 8 at once, typical | 8 at once, p99 |
| --- | --- | --- | --- |
| Original | 25.4 ms | 270 ms | 337 ms |
| Query of #105 | 19.9 ms | 293 ms | 378 ms |
| Query and persistent connections | 13.7 ms | 219 ms | 319 ms |
| Query and Octane | 12.0 ms | 203 ms | 299 ms |

**The query alone is 8% slower here with 8 at once.** It was measured again to be sure, and it only happens when the half CPU is spread over several cores ([evidence of #105](../evidence/105/api.md)). With persistent connections it is 19% faster than the original. This is one more reason to turn them on together.

Here PHP's own time is the limit, not the database, so every gain is smaller.

## Options that were left out

These come from a first test on the same day, with the same machine and data. **They cannot be repeated from this repository**: their code is not in it, by the owner's decision. Compare them only with each other and with that test's original.

| 8 at once | Typical | p99 | API memory | Different answers |
| --- | --- | --- | --- | --- |
| Original, in that test | 56.0 ms | 88.3 ms | 64 MB | |
| Cache, when it has the answer | 25.9 ms | 78.6 ms | 68 MB | Up to 60 s old |
| Node, with the better query | 7.4 ms | 11.9 ms | 374 MB | No gzip |
| Rust, with the better query | 4.7 ms | 7.2 ms | 5 MB | No gzip |

Node and Rust answered only this one route, and would be a second service to keep in step with the rules in Laravel.

## How it was measured

- **Machine:** a virtual machine with 8 CPUs and 10 GB on an Apple M2 Pro. The API had 4 CPUs and 2 GB, PostgreSQL 17 had 2 CPUs, and the load had 2.
- **Data:** 1,000,000 visits of 50,000 customers and 1,000 pros, all invented by [`seed.sql`](../../scripts/bench/seed.sql).
- **Requests:** the first page of 1,200 customers and 300 pros, one pro after every four customers. The clock was fixed at 2026-12-30 18:00 UTC and the read limit was raised, only in the test images.
- **Rounds:** five, with the order of the options changed in each. After 2 seconds of warm-up, 5 seconds with one request at a time and 8 seconds with 8 at once. No round was thrown away.
- **Original:** `main` at `45ba908`. The rest has #105 and not #104, so two of the saved answers are the 500s that #104 fixes.

## Limits

- One laptop, one route, and a database that fits in memory. The live demo has few visits, so its times will not look like these.
- The load ran next to the API, with no network in between.
- Not measured: the other routes with each option, a load longer than seconds, and the live server.
- The restarts were three and the reset was one for each option.
- The API's own tests ran in a copy of the repository. One file, `SeedTest.php`, first failed because the copy had no `apps/mobile/brands`, and passed once it did. Octane was installed for them, but they do not run on its server.

## Repeat it

It needs Docker with 8 CPUs, 6 GB free and 15 GB of disk, plus `jq`. It took 15 minutes here, with the base images already downloaded.

```bash
scripts/bench/run.sh
```

What happens between requests, and when the database goes away, takes about 20 more:

```bash
scripts/bench/leaks-test.sh
```

This removes the containers and the images:

```bash
scripts/bench/run.sh clean
```

Raw results: [`runs.jsonl`](results/runs.jsonl) has the time of every request, [`answers.txt`](results/answers.txt) the comparison and [`checks.txt`](results/checks.txt) the rest. They hold no names, addresses or tokens.
