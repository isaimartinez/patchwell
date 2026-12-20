<?php

declare(strict_types=1);

namespace App\Policies;

use App\Features\ProMove;
use App\Models\RescheduleProposal;
use App\Models\User;
use Illuminate\Auth\Access\Response;
use Laravel\Pennant\Feature;

/**
 * A proposal belongs to its visit: to anyone who cannot see the visit it does not exist (404).
 * Only the customer answers it, and only the visit's pro withdraws it, while the pro has
 * `pro-move` (#17). The other side gets 403 `wrong_role` (design, section 7).
 */
final class ProposalPolicy
{
    public function answer(User $user, RescheduleProposal $proposal): Response
    {
        $visit = $proposal->visit;

        if (! $visit->isCustomer($user) && ! $visit->isPro($user)) {
            return Response::denyAsNotFound();
        }

        return $visit->isCustomer($user) ? Response::allow() : Response::deny('Only the customer can answer these dates.');
    }

    public function withdraw(User $user, RescheduleProposal $proposal): Response
    {
        $visit = $proposal->visit;

        if (! $visit->isCustomer($user) && ! $visit->isPro($user)) {
            return Response::denyAsNotFound();
        }

        return $visit->isPro($user) && Feature::for($user)->active(ProMove::class)
            ? Response::allow()
            : Response::deny('Only the visit\'s pro can withdraw these dates.');
    }
}
