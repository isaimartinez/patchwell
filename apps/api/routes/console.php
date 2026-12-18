<?php

use Illuminate\Support\Facades\Schedule;

// Removes rows of Prunable models, such as idempotency keys older than 24 hours.
Schedule::command('model:prune')->daily();
