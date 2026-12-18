<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\User;

final class IssueToken
{
    public function handle(string $email): IssuedToken
    {
        $user = User::query()->where('email', $email)->sole();

        return new IssuedToken($user->createToken('app')->plainTextToken, $user);
    }
}
