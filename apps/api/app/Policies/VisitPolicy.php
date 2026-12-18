<?php

declare(strict_types=1);

namespace App\Policies;

use App\Enums\Role;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Auth\Access\Response;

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

    /** Change the date. The visit's pro gets 403 `wrong_role` until pro moves exist (#17). */
    public function move(User $user, Visit $visit): Response
    {
        if ($this->view($user, $visit)->denied()) {
            return Response::denyAsNotFound();
        }

        return $visit->isCustomer($user) ? Response::allow() : Response::deny('Only the customer can change the date.');
    }
}
