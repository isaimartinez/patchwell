<?php

declare(strict_types=1);

namespace App\Assistant;

use Carbon\CarbonImmutable;

/** An option id a tool showed the model in this run, and the day behind it. */
final readonly class OfferedOption
{
    public function __construct(
        public string $optionId,
        public string $proDayId,
        public ?string $proposalOptionId,
        public CarbonImmutable $date,
    ) {}
}
