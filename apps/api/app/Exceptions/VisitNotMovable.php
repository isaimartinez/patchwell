<?php

declare(strict_types=1);

namespace App\Exceptions;

use App\Http\Problem;
use App\Http\Resources\VisitResource;
use App\Models\Visit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

/** 409: no pro, final state, or past the cutoff. Carries the current visit (design, section 7). */
final class VisitNotMovable extends RuntimeException
{
    public function __construct(public readonly Visit $visit)
    {
        parent::__construct('This visit can no longer be changed.');
    }

    public function render(Request $request): JsonResponse
    {
        $this->visit->loadMissing(['property', 'customer', 'pro']);

        return Problem::response(409, 'visit_not_movable', ['visit' => (new VisitResource($this->visit))->resolve($request)]);
    }
}
