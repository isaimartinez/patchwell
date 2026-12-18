<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Models\Property;
use App\Models\User;
use App\Models\Visit;

/**
 * Test only. A second customer of the same pro, for the races on a pro's last place (#15): Riley
 * Stone's visit with the scene's pro, on another day, counted on that day.
 */
final class MoveScene
{
    public static function anotherCustomer(ProposalScene $scene, string $date): Visit
    {
        $customer = User::factory()->create(['name' => 'Riley Stone']);
        $property = Property::factory()->for($customer, 'customer')->create(['timezone' => 'America/Mexico_City']);
        $scene->days[$date]->increment('booked');

        return Visit::factory()->for($customer, 'customer')->for($scene->pro, 'pro')->for($property)->on($date)->create();
    }
}
