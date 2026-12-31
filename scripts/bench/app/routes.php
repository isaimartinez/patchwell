<?php

use App\Providers\BenchServiceProvider as Bench;
use App\Providers\KeptReads;
use Carbon\CarbonImmutable;
use Illuminate\Database\Connection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;

// Only in the images scripts/bench/run.sh builds, and only with BENCH_PROBE set.

Route::prefix('api/v1/bench')->group(function () {
    // What this request finds, before it changes anything.
    Route::get('/state', fn () => [
        'served' => ++Bench::$served, // over 1 only where the application stays in memory
        'backend' => DB::scalar('select pg_backend_pid()'),
        'in_transaction' => DB::transactionLevel() > 0 || DB::connection()->getPdo()->inTransaction(),
        'settings' => DB::table('pg_settings')->where('source', 'session')->orderBy('name')->pluck('setting', 'name'),
        'advisory_locks' => DB::scalar("select count(*) from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()"),
        'now' => CarbonImmutable::now()->getTimestamp(),
        'user' => auth('sanctum')->id(),
        'memory' => memory_get_usage(),
    ]);

    // Changes a visit the way the actions do, inside DB::transaction, and stops before the commit.
    Route::get('/cut/{visit}/{how}', fn (string $visit, string $how) => DB::transaction(function () use ($visit, $how) {
        DB::table('visits')->where('id', $visit)->update(['service' => 'Cut']);
        if ($how === 'exception') {
            throw new RuntimeException('cut');
        }
        if ($how === 'exit') {
            exit(1);
        }
        if ($how === 'memory') {
            ini_set('memory_limit', '64M');
            str_repeat('x', 200 * 1024 * 1024);
        }
        if ($how === 'time') {
            set_time_limit(1);
            while (true) {
                hash('sha256', 'x');
            }
        }
    }));

    // Leaks on purpose, to see each check fail.
    Route::get('/leak/person', function (Request $request) {
        $token = $request->query('with');
        Sanctum::getAccessTokenFromRequestUsing(fn () => $token);
    });
    Route::get('/leak/reads', function (Request $request) {
        KeptReads::$table = $request->query('with');
        Connection::resolverFor('pgsql', fn (...$with) => new KeptReads(...$with));
        DB::purge();
    });
    Route::get('/leak/clock', fn () => CarbonImmutable::setTestNow('2001-01-01') ?? '');
    Route::get('/leak/transaction', function (Request $request) {
        DB::beginTransaction();
        DB::table('visits')->where('id', $request->query('with'))->update(['service' => 'Cut']);
    });
    Route::get('/leak/setting', fn () => (string) DB::unprepared("set statement_timeout = '4321ms'"));
    Route::get('/leak/lock', fn () => (string) DB::scalar('select pg_advisory_lock(106)::text'));
    Route::get('/leak/memory', function () {
        Bench::$kept[] = str_repeat('x', 1024);
    });
});
