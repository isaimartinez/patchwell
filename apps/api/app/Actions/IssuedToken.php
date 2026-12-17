<?php

declare(strict_types=1);

namespace App\Actions;

use App\Models\User;

final readonly class IssuedToken
{
    public function __construct(
        public string $token,
        public User $user,
    ) {}
}
