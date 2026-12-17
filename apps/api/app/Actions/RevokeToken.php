<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\User;

final class RevokeToken
{
    public function handle(User $user): void
    {
        $user->currentAccessToken()->delete();
    }
}
