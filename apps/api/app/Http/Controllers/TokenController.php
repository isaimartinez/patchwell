<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\IssueToken;
use App\Actions\RevokeToken;
use App\Http\Requests\IssueTokenRequest;
use App\Http\Resources\IssuedTokenResource;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

final class TokenController extends Controller
{
    public function store(IssueTokenRequest $request, IssueToken $issue): JsonResponse
    {
        return (new IssuedTokenResource($issue->handle($request->string('email')->toString(), $request->string('brand')->toString())))
            ->response()
            ->setStatusCode(201);
    }

    public function destroy(#[CurrentUser] User $user, RevokeToken $revoke): Response
    {
        $revoke->handle($user);

        return response()->noContent();
    }
}
