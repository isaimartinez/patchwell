<?php

declare(strict_types=1);

namespace App\Features;

use App\Models\User;
use Laravel\Pennant\Attributes\Name;

/**
 * Whether a pro can offer other dates (design, section 13). The demo has no markets, so it is
 * decided by the visit's pro. Answering a proposal that already exists never checks it: turning
 * the flag off stops new proposals, and open ones can still be answered (rollback).
 */
#[Name('reschedule-handshake')]
final class RescheduleHandshake
{
    /** The switch that turns it off for everyone at once, whatever was stored for each pro. */
    public function before(User $pro): ?bool
    {
        return config()->boolean('patchwell.flags.reschedule_handshake') ? null : false;
    }

    public function resolve(User $pro): bool
    {
        return true;
    }
}
