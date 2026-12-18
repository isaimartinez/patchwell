<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\ChangeDraft;
use App\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * A draft belongs to its visit: to anyone who cannot see the visit it does not exist (404). Only
 * the customer confirms or closes it; the visit's pro gets 403 `wrong_role` (design, section 7).
 */
final class ChangeDraftPolicy
{
    public function confirm(User $user, ChangeDraft $draft): Response
    {
        return $this->customerOnly($user, $draft);
    }

    public function discard(User $user, ChangeDraft $draft): Response
    {
        return $this->customerOnly($user, $draft);
    }

    private function customerOnly(User $user, ChangeDraft $draft): Response
    {
        $visit = $draft->visit;

        if (! $visit->isCustomer($user) && ! $visit->isPro($user)) {
            return Response::denyAsNotFound();
        }

        return $visit->isCustomer($user) ? Response::allow() : Response::deny('Only the customer can answer this change.');
    }
}
