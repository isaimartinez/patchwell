<?php

namespace Database\Factories;

use App\Models\ProDay;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ProDay>
 */
class ProDayFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'pro_id' => User::factory()->pro(),
            'date' => now()->addWeek()->toDateString(),
            'capacity' => 3,
            'booked' => 0,
        ];
    }
}
