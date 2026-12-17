<?php

declare(strict_types=1);

namespace App\Visits;

use App\Enums\VisitAction;

final readonly class ActionSet
{
    /**
     * @param  list<VisitAction>  $allowed
     * @param  list<BlockedAction>  $blocked
     */
    public function __construct(
        public array $allowed = [],
        public array $blocked = [],
    ) {}

    public function allows(VisitAction $action): bool
    {
        return in_array($action, $this->allowed, true);
    }
}
