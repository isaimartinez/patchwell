<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\RescheduleProposal;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * A proposal belongs to its visit: to anyone who cannot see the visit it does not exist (404).
 * Only the customer answers it; its pro gets 403 `wrong_role` (design, section 7).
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
}
