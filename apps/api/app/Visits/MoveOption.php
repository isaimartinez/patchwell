<?php

declare(strict_types=1);

namespace App\Visits;

use Carbon\CarbonImmutable;

/** A day the visit can move to now: a `pd_` day with room or a `po_` offered day, by public id. */
final readonly class MoveOption
{
    public function __construct(
        public string $id,
        public CarbonImmutable $date,
        public bool $insideWindow,
    ) {}
}
