<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\RequestPerson;
use App\Http\Requests\RequestPersonRequest;
use App\Http\Resources\HandoffResource;
use App\Http\Resources\VisitResource;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

// Authorized by the route (`can:requestPerson,visit`), before the idempotency check.
final class HandoffController extends Controller
{
    public function __invoke(RequestPersonRequest $request, Visit $visit, #[CurrentUser] User $user, RequestPerson $requestPerson): JsonResponse
    {
        $visit->load(VisitResource::WITH);

        return (new HandoffResource($requestPerson->handle($visit, $user, $request->reason())))
            ->response()
            ->setStatusCode(201);
    }
}
