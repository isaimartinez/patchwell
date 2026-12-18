<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\User;

final class IssueToken
{
    /** Throws ModelNotFoundException, a 404, when the brand has nobody with that email. */
    public function handle(string $email, string $brand): IssuedToken
    {
        $user = User::query()->where('brand', $brand)->where('email', $email)->firstOrFail();

        return new IssuedToken($user->createToken('app')->plainTextToken, $user);
    }
}
