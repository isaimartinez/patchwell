<?php

declare(strict_types=1);

namespace App\Exceptions;

use App\Http\Problem;
use App\Http\Resources\VisitResource;
use App\Models\Visit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

/**
 * A 409 that carries the current visit, so the app can show the new state without another request
 * (design, section 7, "Errors"). Thrown inside the change's transaction, so nothing is kept. The
 * visit is read again when the answer is written, after that transaction rolled back.
 */
abstract class VisitConflict extends RuntimeException
{
    public function __construct(public readonly Visit $visit, string $message)
    {
        parent::__construct($message);
    }

    abstract public function problemCode(): string;

    public function render(Request $request): JsonResponse
    {
        $visit = $this->visit->fresh(VisitResource::WITH) ?? $this->visit;

        return Problem::response(409, $this->problemCode(), ['visit' => (new VisitResource($visit))->resolve($request)]);
    }
}
