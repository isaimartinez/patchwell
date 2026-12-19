<?php

declare(strict_types=1);

namespace App\Features;

use App\Models\User;
use Laravel\Pennant\Attributes\Name;

/**
 * Whether a pro can act on a visit: move it inside the window, offer dates and withdraw them
 * (#17). Decided by the pro. Off, the pro gets no actions and `move` answers 403 `wrong_role`, as
 * in #15. Checked by VisitActions and VisitPolicy only, never inside an Action, so the seed can
 * still offer dates with it off.
 */
#[Name('pro-move')]
final class ProMove
{
    /** The switch that turns it off for everyone at once, whatever was stored for each pro. */
    public function before(User $pro): ?bool
    {
        return config()->boolean('patchwell.flags.pro_move') ? null : false;
    }

    public function resolve(User $pro): bool
    {
        return true;
    }
}
