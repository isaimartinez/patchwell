<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ListMoveOptions;
use App\Actions\MoveVisit;
use App\Enums\RescheduleReason;
use App\Http\Requests\MoveVisitRequest;
use App\Http\Resources\MoveOptionResource;
use App\Http\Resources\VisitResource;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

// Authorized by the routes (`can:move,visit`), before the idempotency check.
final class MoveController extends Controller
{
    /**
     * The days, the fixed list of reasons a pro picks from before any proposal exists, and how many
     * days one offer holds, from the setting `ProposeDatesRequest` checks (#17).
     */
    public function options(Visit $visit, #[CurrentUser] User $user, ListMoveOptions $list): AnonymousResourceCollection
    {
        $max = config()->integer('patchwell.proposal.max_options');
        $count = match ($max) {
            1 => 'one',
            2 => 'two',
            3 => 'three',
            default => (string) $max,
        };

        return MoveOptionResource::collection($list->handle($visit, $user))->additional(['meta' => [
            'reasons' => RescheduleReason::options(),
            'offer' => ['max' => $max, 'hint' => "Offer up to {$count}. {$visit->customer->firstName()} picks one."],
        ]]);
    }

    public function move(MoveVisitRequest $request, Visit $visit, #[CurrentUser] User $user, MoveVisit $move): VisitResource
    {
        return new VisitResource($move->handle($visit, $user, $request->optionId(), reason: $request->reason(), note: $request->note()));
    }
}
