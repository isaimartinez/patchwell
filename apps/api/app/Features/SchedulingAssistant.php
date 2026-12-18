<?php

declare(strict_types=1);

namespace App\Features;

use App\Models\User;
use Laravel\Pennant\Attributes\Name;

/**
 * Whether a customer can write to the scheduling assistant (design, section 13). Decided by the
 * customer and off until given: the seed gives it to Morgan. It needs the first flag, so either
 * switch turns it off for everyone. A draft made before can still be confirmed (rollback).
 */
#[Name('scheduling-assistant')]
final class SchedulingAssistant
{
    public function before(User $customer): ?bool
    {
        return config()->boolean('patchwell.flags.scheduling_assistant') && config()->boolean('patchwell.flags.reschedule_handshake')
            ? null
            : false;
    }

    public function resolve(User $customer): bool
    {
        return false;
    }
}
