<?php

declare(strict_types=1);

namespace App\Visits;

use App\Enums\BlockedReason;
use App\Enums\VisitAction;

final readonly class BlockedAction
{
    public function __construct(
        public VisitAction $action,
        public BlockedReason $reason,
        public string $label,
    ) {}
}
