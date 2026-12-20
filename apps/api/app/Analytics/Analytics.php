<?php

declare(strict_types=1);

namespace App\Analytics;

use App\Models\AnalyticsEvent;
use App\Models\User;

/**
 * Writes an analytics event. Call it inside the transaction of the change it describes,
 * so the event exists only if the change does (design, section 12). Not final, so tests can
 * make it fail.
 */
class Analytics
{
    /** @param  array<string, mixed>  $properties */
    public function record(string $name, User $user, array $properties): void
    {
        AnalyticsEvent::query()->create([
            'name' => $name,
            'user_id' => $user->id,
            'brand' => $user->brand,
            'properties' => $properties,
            'occurred_at' => now(),
        ]);
    }

    /**
     * An event nobody acted for, such as an expiry by the scheduler (#18): no user, and the brand
     * of what changed.
     *
     * @param  array<string, mixed>  $properties
     */
    public function recordForBrand(string $name, string $brand, array $properties): void
    {
        AnalyticsEvent::query()->create([
            'name' => $name,
            'user_id' => null,
            'brand' => $brand,
            'properties' => $properties,
            'occurred_at' => now(),
        ]);
    }
}
