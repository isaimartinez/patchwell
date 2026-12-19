<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\AcceptProposal;
use App\Actions\DeclineProposal;
use App\Actions\ProposeDates;
use App\Actions\WithdrawProposal;
use App\Http\Requests\AcceptProposalRequest;
use App\Http\Requests\ProposeDatesRequest;
use App\Http\Resources\VisitResource;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

// Authorized by the routes (`can:propose,visit`, `can:answer,proposal`, `can:withdraw,proposal`),
// before the idempotency check.
final class ProposalController extends Controller
{
    /** 201 with the visit, whose `proposal` is the new one: the app draws "Dates sent" from it (#17). */
    public function store(ProposeDatesRequest $request, Visit $visit, #[CurrentUser] User $user, ProposeDates $propose): JsonResponse
    {
        $proposal = $propose->handle($visit, $user, $request->proDayIds(), $request->reason(), $request->note());

        return (new VisitResource($proposal->visit()->with(VisitResource::WITH)->sole()))->response()->setStatusCode(201);
    }

    public function accept(AcceptProposalRequest $request, RescheduleProposal $proposal, #[CurrentUser] User $user, AcceptProposal $accept): VisitResource
    {
        return new VisitResource($accept->handle($proposal, $request->option(), $user));
    }

    public function decline(RescheduleProposal $proposal, #[CurrentUser] User $user, DeclineProposal $decline): VisitResource
    {
        return new VisitResource($decline->handle($proposal, $user));
    }

    public function withdraw(RescheduleProposal $proposal, #[CurrentUser] User $user, WithdrawProposal $withdraw): VisitResource
    {
        return new VisitResource($withdraw->handle($proposal, $user));
    }
}
