<?php

use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

pest()->extend(TestCase::class)->use(RefreshDatabase::class)->in('Feature');

// Race tests start other processes, which cannot see a transaction that is never committed.
pest()->extend(TestCase::class)->use(DatabaseTruncation::class)->in('Race');
