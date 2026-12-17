<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Actions\IssuedToken;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @property IssuedToken $resource */
final class IssuedTokenResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $user = $this->resource->user;

        return [
            'token' => $this->resource->token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'role' => $user->role->value,
                'brand' => $user->brand,
            ],
        ];
    }
}
