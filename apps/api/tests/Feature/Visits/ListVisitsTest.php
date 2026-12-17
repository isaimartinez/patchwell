<?php

use App\Models\Property;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Laravel\Sanctum\Sanctum;

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
});

it('lists only the customer\'s own visits, next date first', function () {
    $morgan = User::factory()->create();
    $property = Property::factory()->for($morgan, 'customer')->create();
    $late = Visit::factory()->for($morgan, 'customer')->for($property)->on('2026-12-24')->create();
    $sameDay = Visit::factory()->count(2)->for($morgan, 'customer')->for($property)->on('2026-12-20')->create()->sortBy('id');
    Visit::factory()->on('2026-12-19')->create(); // someone else's

    Sanctum::actingAs($morgan);

    $this->getJson('/api/v1/visits')
        ->assertOk()
        ->assertJsonPath('data.*.id', [...$sameDay->pluck('id'), $late->id])
        ->assertJsonPath('data.2.scheduled_date', ['date' => '2026-12-24', 'label' => 'Thursday, December 24'])
        ->assertJsonPath('meta', ['next_cursor' => null]);
});

it('lists for a pro only the visits where they are the current pro', function () {
    [$dana, $kai] = User::factory()->pro()->count(2)->create();
    $danas = Visit::factory()->count(2)->for($dana, 'pro')->sequence(['scheduled_date' => '2026-12-21'], ['scheduled_date' => '2026-12-22'])->create();
    Visit::factory()->for($kai, 'pro')->create();
    Visit::factory()->needsPro()->create();

    Sanctum::actingAs($dana);

    $this->getJson('/api/v1/visits')
        ->assertOk()
        ->assertJsonPath('data.*.id', $danas->pluck('id')->all())
        ->assertJsonPath('data.0.customer.name', $danas->first()->customer->name)
        ->assertJsonMissingPath('data.0.pro');
});

it('pages 20 at a time with a cursor', function () {
    $morgan = User::factory()->create();
    $property = Property::factory()->for($morgan, 'customer')->create();
    $visits = Visit::factory()->count(25)->for($morgan, 'customer')->for($property)
        ->sequence(fn ($sequence) => ['scheduled_date' => CarbonImmutable::parse('2026-12-18')->addDays(intdiv($sequence->index, 2))->toDateString()])
        ->create()
        ->sortBy(fn (Visit $visit) => [$visit->scheduled_date->toDateString(), $visit->id]);

    Sanctum::actingAs($morgan);

    $first = $this->getJson('/api/v1/visits')->assertOk()->assertJsonCount(20, 'data');
    $cursor = $first->json('meta.next_cursor');
    expect($cursor)->toBeString();

    $second = $this->getJson('/api/v1/visits?cursor='.urlencode($cursor))->assertOk()->assertJsonCount(5, 'data')
        ->assertJsonPath('meta.next_cursor', null);

    expect([...$first->json('data.*.id'), ...$second->json('data.*.id')])->toBe($visits->pluck('id')->values()->all());
});

it('lists nothing for a pro with no visits', function () {
    Sanctum::actingAs(User::factory()->pro()->create());

    $this->getJson('/api/v1/visits')->assertOk()->assertExactJson(['data' => [], 'meta' => ['next_cursor' => null]]);
});
