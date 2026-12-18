<?php

namespace Database\Factories;

use App\Enums\VisitStatus;
use App\Models\Property;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Visit>
 */
class VisitFactory extends Factory
{
    /**
     * A scheduled visit a week from today, on a window of one day, at a property of its customer,
     * with a pro of the customer's brand (#14: the database refuses any other).
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $date = now()->addWeek()->toDateString();

        return [
            'customer_id' => User::factory(),
            'pro_id' => fn (array $attributes) => User::factory()->pro()->create([
                'brand' => User::query()->whereKey($attributes['customer_id'])->value('brand'),
            ]),
            'property_id' => fn (array $attributes) => Property::factory()->create(['customer_id' => $attributes['customer_id']]),
            'status' => VisitStatus::Scheduled,
            'service' => 'Lawn mowing',
            'original_date' => $date,
            'scheduled_date' => $date,
            'window_start' => $date,
            'window_end' => $date,
            'version' => 1,
        ];
    }

    /** On this date, with a window of that one day. */
    public function on(string $date): static
    {
        return $this->state(fn (array $attributes) => [
            'original_date' => $date,
            'scheduled_date' => $date,
            'window_start' => $date,
            'window_end' => $date,
        ]);
    }

    public function needsPro(): static
    {
        return $this->state(fn (array $attributes) => ['status' => VisitStatus::NeedsPro, 'pro_id' => null]);
    }
}
