<?php

declare(strict_types=1);

namespace Tests\Support;

use Illuminate\Console\Command;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\Events\TransactionCommitted;
use Illuminate\Database\Events\TransactionCommitting;
use Illuminate\Database\Events\TransactionRolledBack;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use RuntimeException;

/**
 * Test only. Sends one HTTP request through the whole kernel (routes, middleware, policy,
 * controller) in a process of its own, so two of them can race on PostgreSQL (tests/Race).
 * Registered only by tests/Support/race.php, never by the app. It prints one JSON line: the
 * status, the problem's `code` if it failed, the `Idempotent-Replayed` header, a hash of the body,
 * and when the request read and wrote its idempotency key and ended its transaction, so a test
 * can assert that two requests overlapped. One process can touch a file once its key is
 * inserted, and the other start only when that file exists, so the order does not rest on how
 * fast each process boots. The pauses, the signal and the forced failure come from listeners: no
 * production code waits for a test.
 */
final class RaceRequestCommand extends Command
{
    protected $signature = 'race:request
        {method : the HTTP method}
        {uri : the path, such as /api/v1/proposals/1/accept}
        {token : the Sanctum token}
        {key : the Idempotency-Key}
        {body=[] : the JSON body}
        {--start-after=0 : seconds to wait before sending the request}
        {--start-when= : a file to wait for before sending the request}
        {--signal-after-key= : a file to create once the idempotency key is inserted}
        {--hold-before-commit=0 : seconds to wait, holding the transaction open, before the commit}
        {--pause-after-first-write=0 : seconds to wait, holding its first row lock, after the first update of a visit or a day in the change}
        {--fail-after-change=0 : seconds to wait after the change, before failing with a 500}';

    /** @var array<string, float|null> */
    private array $times = [
        'started_at' => null,
        'keys_read_at' => null,
        'key_inserted_at' => null,
        'committing_at' => null,
        'committed_at' => null,
        'failed_at' => null,
        'rolled_back_at' => null,
        'finished_at' => null,
    ];

    public function handle(Kernel $kernel): int
    {
        $this->record();
        $this->holdBeforeCommit((float) $this->option('hold-before-commit'));
        $this->pauseAfterFirstWrite((float) $this->option('pause-after-first-write'));
        $this->failAfterChange((float) $this->option('fail-after-change'));
        $this->signalAfterKey($this->option('signal-after-key'));

        usleep((int) ((float) $this->option('start-after') * 1_000_000));
        $this->waitFor($this->option('start-when'));

        $request = Request::create((string) $this->argument('uri'), (string) $this->argument('method'), server: [
            'HTTP_ACCEPT' => 'application/json',
            'CONTENT_TYPE' => 'application/json',
            'HTTP_AUTHORIZATION' => 'Bearer '.$this->argument('token'),
            'HTTP_IDEMPOTENCY_KEY' => (string) $this->argument('key'),
        ], content: (string) $this->argument('body'));

        $this->times['started_at'] = microtime(true);
        $response = $kernel->handle($request);
        $this->times['finished_at'] = microtime(true);
        $kernel->terminate($request, $response);

        $body = json_decode((string) $response->getContent(), true);

        $this->line((string) json_encode([
            'status' => $response->getStatusCode(),
            'code' => is_array($body) && is_string($body['code'] ?? null) ? $body['code'] : null,
            'replayed' => $response->headers->get('Idempotent-Replayed'),
            'body_sha' => hash('sha256', (string) $response->getContent()),
            ...$this->times,
        ]));

        return self::SUCCESS;
    }

    /** Notes when the key was first looked for and inserted, and when the outermost transaction ended. */
    private function record(): void
    {
        DB::listen(function (QueryExecuted $query) {
            if ($query->connection->transactionLevel() === 0) {
                return;
            }
            if ($this->times['keys_read_at'] === null && preg_match('/^select .* from "idempotency_keys"/i', $query->sql)) {
                $this->times['keys_read_at'] = microtime(true);
            }
            if ($this->times['key_inserted_at'] === null && preg_match('/^insert into "idempotency_keys"/i', $query->sql)) {
                $this->times['key_inserted_at'] = microtime(true);
            }
        });

        Event::listen(function (TransactionCommitted $event) {
            if ($event->connection->transactionLevel() === 0) {
                $this->times['committed_at'] = microtime(true);
            }
        });

        Event::listen(function (TransactionRolledBack $event) {
            if ($event->connection->transactionLevel() === 0) {
                $this->times['rolled_back_at'] = microtime(true);
            }
        });
    }

    /** Waits, holding the transaction open, then notes the moment just before the COMMIT is sent. */
    private function holdBeforeCommit(float $seconds): void
    {
        Event::listen(function (TransactionCommitting $event) use ($seconds) {
            if ($seconds > 0) {
                $event->connection->select('select pg_sleep(?)', [$seconds]);
            }
            $this->times['committing_at'] = microtime(true);
        });
    }

    /** Holds the first row the change locks, whichever table it is in, so another process can take the next one. */
    private function pauseAfterFirstWrite(float $seconds): void
    {
        $paused = false;
        DB::listen(function (QueryExecuted $query) use ($seconds, &$paused) {
            if ($seconds <= 0 || $paused || ! preg_match('/^update "(visits|pro_days)"/i', $query->sql)) {
                return;
            }
            $paused = true;
            $query->connection->select('select pg_sleep(?)', [$seconds]);
        });
    }

    private function signalAfterKey(mixed $path): void
    {
        if (! is_string($path) || $path === '') {
            return;
        }

        DB::listen(function (QueryExecuted $query) use ($path) {
            if (preg_match('/^insert into "idempotency_keys"/i', $query->sql) && ! file_exists($path)) {
                touch($path);
            }
        });
    }

    /** Fails loudly if the other process never signals. */
    private function waitFor(mixed $path): void
    {
        if (! is_string($path) || $path === '') {
            return;
        }

        $deadline = microtime(true) + 30;
        while (! file_exists($path)) {
            if (microtime(true) > $deadline) {
                throw new RuntimeException("Test only: no signal at {$path} after 30 seconds.");
            }
            usleep(5_000);
        }
    }

    /** Once the change has written its first event, waits, then fails as a bug would. */
    private function failAfterChange(float $seconds): void
    {
        $failed = false;
        DB::listen(function (QueryExecuted $query) use ($seconds, &$failed) {
            if ($seconds <= 0 || $failed || ! preg_match('/^insert into "analytics_events"/i', $query->sql)) {
                return;
            }
            $failed = true;
            $query->connection->select('select pg_sleep(?)', [$seconds]);
            // The ROLLBACK is sent after this moment.
            $this->times['failed_at'] = microtime(true);

            throw new RuntimeException('Test only: the request fails after its change.');
        });
    }
}
