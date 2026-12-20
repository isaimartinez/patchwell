<?php

use Illuminate\Support\Facades\Schedule;

// Removes rows of Prunable models, such as idempotency keys older than 24 hours.
Schedule::command('model:prune')->daily();

// Reminders halfway to a proposal's deadline, and the expiry past it (#18). Every write is
// conditional, so a late or a second run changes nothing. Only while its switch is on.
Schedule::command('patchwell:proposal-deadlines')
    ->everyMinute()
    ->when(fn () => config()->boolean('patchwell.flags.proposal_expiry'));

// Reports every pro day whose `booked` differs from its visits and held offers (#18). It only
// reads, so it runs whatever the expiry switch says, before the reset at 09:00.
Schedule::command('patchwell:check-booked')->dailyAt('08:30');

// The public demo goes back to its seed every night at 03:00 in Mexico City (docs/deploy.md).
Schedule::command('patchwell:demo-reset')
    ->dailyAt('09:00')
    ->when(fn () => config()->boolean('patchwell.demo.reset'));
