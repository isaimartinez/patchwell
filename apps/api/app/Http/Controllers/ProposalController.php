<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\AcceptProposal;
use App\Actions\DeclineProposal;
use App\Http\Requests\AcceptProposalRequest;
use App\Http\Resources\VisitResource;
use App\Models\RescheduleProposal;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;

// Authorized by the routes (`can:answer,proposal`), before the idempotency check.
final class ProposalController extends Controller
{
    public function accept(AcceptProposalRequest $request, RescheduleProposal $proposal, #[CurrentUser] User $user, AcceptProposal $accept): VisitResource
    {
        return new VisitResource($accept->handle($proposal, $request->option(), $user));
    }

    public function decline(RescheduleProposal $proposal, #[CurrentUser] User $user, DeclineProposal $decline): VisitResource
    {
        return new VisitResource($decline->handle($proposal, $user));
    }
}
