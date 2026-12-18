<?php

declare(strict_types=1);

namespace App\Features;

use App\Models\User;
use Laravel\Pennant\Attributes\Name;

/**
 * Whether a customer can change the date of a visit to another day the pro has room (rule 10,
 * #15). Decided by the customer. Answering a proposal never checks it: through accept, or a
 * `po_` id sent to move. Off, "Change the date" is in neither list of a visit's actions.
 */
#[Name('customer-move')]
final class CustomerMove
{
    /** The switch that turns it off for everyone at once, whatever was stored for each customer. */
    public function before(User $customer): ?bool
    {
        return config()->boolean('patchwell.flags.customer_move') ? null : false;
    }

    public function resolve(User $customer): bool
    {
        return true;
    }
}
