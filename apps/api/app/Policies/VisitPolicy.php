<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\Role;
use App\Features\ProMove;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Auth\Access\Response;
use Laravel\Pennant\Feature;

/**
 * Only the visit's customer and its current pro can see it. To anyone else it does not exist,
 * so the answer is the same 404 as for a missing visit (design, section 7, "Access").
 */
final class VisitPolicy
{
    public function view(User $user, Visit $visit): Response
    {
        return $visit->isCustomer($user) || $visit->isPro($user) ? Response::allow() : Response::denyAsNotFound();
    }

    public function requestPerson(User $user, Visit $visit): Response
    {
        if ($this->view($user, $visit)->denied()) {
            return Response::denyAsNotFound();
        }

        return $user->role === Role::Customer ? Response::allow() : Response::deny('Only the customer can ask for a person.');
    }

    /**
     * Reading and writing the conversation. Whether the assistant is on is not checked here: with
     * it off, the conversation and its draft can still be read (design, section 13).
     */
    public function messageAssistant(User $user, Visit $visit): Response
    {
        if ($this->view($user, $visit)->denied()) {
            return Response::denyAsNotFound();
        }

        return $user->role === Role::Customer ? Response::allow() : Response::deny('Only the customer can write to the assistant.');
    }

    /**
     * Change the date: the customer, and the visit's pro while the pro has `pro-move` (#17). With
     * it off, the pro gets 403 `wrong_role`, as in #15.
     */
    public function move(User $user, Visit $visit): Response
    {
        if ($this->view($user, $visit)->denied()) {
            return Response::denyAsNotFound();
        }

        return $visit->isCustomer($user) || ($visit->isPro($user) && Feature::for($user)->active(ProMove::class))
            ? Response::allow()
            : Response::deny('Only the customer can change the date.');
    }

    /**
     * Offer other dates: the visit's pro, while the pro has `pro-move` (#17). The customer, and the
     * pro with it off, get 403 `wrong_role`. Whether the rules allow it now is ProposeDates' answer.
     */
    public function propose(User $user, Visit $visit): Response
    {
        if ($this->view($user, $visit)->denied()) {
            return Response::denyAsNotFound();
        }

        return $visit->isPro($user) && Feature::for($user)->active(ProMove::class)
            ? Response::allow()
            : Response::deny('Only the visit\'s pro can offer dates.');
    }
}
