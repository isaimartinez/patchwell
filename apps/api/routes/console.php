<?php

use Illuminate\Support\Facades\Schedule;

// Removes rows of Prunable models, such as idempotency keys older than 24 hours.
Schedule::command('model:prune')->daily();

// Reminders halfway to a proposal's deadline, and the expiry past it (#18). Every write is
// conditional, so a late or a second run changes nothing. Only while its switch is on.
Schedule::command('patchwell:proposal-deadlines')
    ->everyMinute()
    ->when(fn () => config()->boolean('patchwell.flags.proposal_expiry'));

// The public demo goes back to its seed every night at 03:00 in Mexico City (docs/deploy.md).
Schedule::command('patchwell:demo-reset')
    ->dailyAt('09:00')
    ->when(fn () => config()->boolean('patchwell.demo.reset'));
