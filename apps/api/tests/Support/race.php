<?php

// Test only: `php artisan` with tests/Support/RaceCommand, RaceRequestCommand,
// RaceProposeCommand and RaceExpireCommand added. The race tests start two of these at once
// against PostgreSQL. The app itself never registers them.

use Illuminate\Console\Application as Artisan;
use Illuminate\Foundation\Application;
use Symfony\Component\Console\Input\ArgvInput;
use Tests\Support\RaceCommand;
use Tests\Support\RaceExpireCommand;
use Tests\Support\RaceProposeCommand;
use Tests\Support\RaceRequestCommand;

require __DIR__.'/../../vendor/autoload.php';

Artisan::starting(fn (Artisan $artisan) => $artisan->resolveCommands([RaceCommand::class, RaceRequestCommand::class, RaceProposeCommand::class, RaceExpireCommand::class]));

/** @var Application $app */
$app = require __DIR__.'/../../bootstrap/app.php';

exit($app->handleCommand(new ArgvInput));
