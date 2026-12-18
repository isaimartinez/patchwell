<?php

declare(strict_types=1);

namespace App\Visits;

use App\Models\Visit;

/**
 * Every change to a visit goes through its version (design, section 6): UPDATE visits SET ...,
 * version = version + 1 WHERE id = ? AND version = ?. No row changed means someone else changed
 * the visit since it was read, and the caller rolls the whole transaction back.
 */
final class VisitVersion
{
    /** @param  array<string, mixed>  $changes  raw column values */
    public function bump(Visit $visit, array $changes = []): bool
    {
        return Visit::query()
            ->whereKey($visit->id)
            ->where('version', $visit->version)
            ->increment('version', 1, $changes) === 1;
    }
}
