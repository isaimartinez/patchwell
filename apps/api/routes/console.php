<?php

use Illuminate\Support\Facades\Schedule;

// Removes rows of Prunable models, such as idempotency keys older than 24 hours.
Schedule::command('model:prune')->daily();

// The public demo goes back to its seed every night at 03:00 in Mexico City (docs/deploy.md).
Schedule::command('patchwell:demo-reset')
    ->dailyAt('09:00')
    ->when(fn () => config()->boolean('patchwell.demo.reset'));
