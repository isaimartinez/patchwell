<?php

declare(strict_types=1);

namespace App\Visits;

use App\Enums\BlockedReason;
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

    /** Why the action is greyed, or null when it is allowed or not shown at all. */
    public function blockedReason(VisitAction $action): ?BlockedReason
    {
        foreach ($this->blocked as $blocked) {
            if ($blocked->action === $action) {
                return $blocked->reason;
            }
        }

        return null;
    }
}
