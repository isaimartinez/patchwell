<?php

declare(strict_types=1);

namespace Tests\Support;

use Illuminate\Process\Pool;
use Illuminate\Support\Facades\Process;

/** Test only. Starts the race commands of tests/Support/race.php at once, for tests/Race. */
final class RaceProcesses
{
    /**
     * Starts every command at once and waits for them.
     *
     * @param  array<string, list<string>>  $commands  name => arguments of tests/Support/race.php
     * @param  array<string, string>  $env  variables every process gets on top of the test's, such as a flag's switch
     * @return array<string, array<string, mixed>> name => the JSON line it printed
     */
    public static function startTogether(array $commands, array $env = []): array
    {
        $results = Process::pool(function (Pool $pool) use ($commands, $env) {
            foreach ($commands as $name => $arguments) {
                $pool->as($name)->path(base_path())->timeout(60)->env($env)->command([PHP_BINARY, 'tests/Support/race.php', ...$arguments]);
            }
        })->start()->wait();

        return collect($commands)->map(function ($arguments, string $name) use ($results) {
            $output = json_decode(trim($results[$name]->output()), true);

            expect($output)->toBeArray("{$name} crashed: ".$results[$name]->output().$results[$name]->errorOutput());

            return $output;
        })->all();
    }
}
