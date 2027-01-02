<?php

namespace App\Providers;

use Carbon\CarbonImmutable;
use Illuminate\Database\PostgresConnection;
use Illuminate\Support\ServiceProvider;

// Only in the images scripts/bench/run.sh builds: a fixed clock, a higher read limit, and the
// routes that look for anything left between requests.
class BenchServiceProvider extends ServiceProvider
{
    public static int $served = 0;

    /** @var list<string> */
    public static array $kept = [];

    public function boot(): void
    {
        if ($now = getenv('BENCH_NOW')) {
            CarbonImmutable::setTestNow($now);
        }
        if ($reads = getenv('BENCH_READS')) {
            config(['patchwell.rate_limits.reads' => (int) $reads]);
        }
        if (getenv('BENCH_PROBE')) {
            $this->loadRoutesFrom(base_path('routes/bench.php'));
        }
    }
}

// A connection that remembers what it read from one table: the leak that the token and flag checks
// have to catch.
class KeptReads extends PostgresConnection
{
    public static ?string $table = null;

    /** @var array<string, mixed> */
    private static array $kept = [];

    public function select($query, $bindings = [], $useReadPdo = true, array $fetchUsing = [])
    {
        if (self::$table === null || ! str_contains($query, '"'.self::$table.'"')) {
            return parent::select($query, $bindings, $useReadPdo, $fetchUsing);
        }

        return self::$kept[$query.json_encode($bindings)] ??= parent::select($query, $bindings, $useReadPdo, $fetchUsing);
    }
}
