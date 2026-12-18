<?php

declare(strict_types=1);

namespace Tests\Support;

use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Assert;

/**
 * Test only. The race tests need two processes on one PostgreSQL database. Elsewhere they skip,
 * unless `PATCHWELL_REQUIRE_RACE_TESTS=1` says they must run (CI's PostgreSQL step): then they
 * fail, so a wrong connection cannot pass as a green run with the races skipped.
 */
final class RaceDatabase
{
    public const REQUIRE = 'PATCHWELL_REQUIRE_RACE_TESTS';

    public static function require(): void
    {
        $driver = DB::connection()->getDriverName();
        if ($driver === 'pgsql') {
            return;
        }

        $reason = 'Races need two processes on one PostgreSQL database. SQLite runs writes one after another, and the test database lives in one process\'s memory.';

        if (getenv(self::REQUIRE) === '1') {
            Assert::fail(self::REQUIRE."=1, but the database connection is {$driver}, not pgsql. {$reason}");
        }

        Assert::markTestSkipped($reason);
    }
}
