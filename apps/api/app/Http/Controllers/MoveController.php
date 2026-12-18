<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\ListMoveOptions;
use App\Actions\MoveVisit;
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
    public function options(Visit $visit, #[CurrentUser] User $user, ListMoveOptions $list): AnonymousResourceCollection
    {
        return MoveOptionResource::collection($list->handle($visit, $user));
    }

    public function move(MoveVisitRequest $request, Visit $visit, #[CurrentUser] User $user, MoveVisit $move): VisitResource
    {
        return new VisitResource($move->handle($visit, $user, $request->optionId()));
    }
}
