<?php

declare(strict_types=1);

namespace App\Visits;

use App\Models\Visit;

final readonly class VisitPage
{
    /** @param  list<Visit>  $visits */
    public function __construct(
        public array $visits,
        public ?VisitCursor $next,
    ) {}
}
