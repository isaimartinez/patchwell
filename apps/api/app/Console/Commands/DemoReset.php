<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Schema;

/**
 * Puts the public demo back to its seeded state (docs/deploy.md). It only runs where
 * `patchwell.demo.reset` is on, so it cannot wipe a database by accident.
 */
final class DemoReset extends Command
{
    protected $signature = 'patchwell:demo-reset {--if-empty : Seed only when there are no users, as on the first deploy}';

    protected $description = 'Drop every table, migrate and seed the demo again';

    public function handle(): int
    {
        if (! config()->boolean('patchwell.demo.reset')) {
            $this->error('The demo reset is off (PATCHWELL_DEMO_RESET). Nothing was changed.');

            return self::FAILURE;
        }

        if ($this->option('if-empty')) {
            if (Schema::hasTable('users') && User::query()->exists()) {
                $this->info('The demo already has data. Nothing was changed.');

                return self::SUCCESS;
            }

            return $this->call('db:seed', ['--force' => true]);
        }

        return $this->call('migrate:fresh', ['--seed' => true, '--force' => true]);
    }
}
