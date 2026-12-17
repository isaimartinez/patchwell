<?php

use App\Models\Property;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Support\Collection;
use Laravel\Sanctum\Sanctum;

// "Next date first": upcoming visits by date, then past and final visits, newest first.
// 18:00 UTC is 12:00 on Thursday, December 17 in Mexico City.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->morgan = User::factory()->create();
    $this->home = Property::factory()->for($this->morgan, 'customer')->create(['timezone' => 'America/Mexico_City']);
    $this->visits = fn (array $dates, string $status = 'scheduled') => Visit::factory()->count(count($dates))
        ->for($this->morgan, 'customer')->for($this->home)
        ->sequence(...array_map(fn (string $date) => ['scheduled_date' => $date, 'window_start' => $date, 'window_end' => $date, 'status' => $status], $dates))
        ->create();
    // Follows every cursor and returns the ids of each page.
    $this->pages = function (): array {
        $pages = [];
        $url = '/api/v1/visits';
        while ($url !== null) {
            $response = $this->getJson($url)->assertOk();
            $pages[] = $response->json('data.*.id');
            $cursor = $response->json('meta.next_cursor');
            $url = $cursor === null ? null : '/api/v1/visits?cursor='.urlencode($cursor);
        }

        return $pages;
    };
    $this->upcoming = fn (Collection $visits) => $visits->sortBy([['scheduled_date', 'asc'], ['id', 'asc']])->pluck('id')->values()->all();
    $this->past = fn (Collection $visits) => $visits->sortBy([['scheduled_date', 'desc'], ['id', 'desc']])->pluck('id')->values()->all();
});

it('lists the customer\'s own upcoming visits by date, then the rest newest first', function () {
    $today = ($this->visits)(['2026-12-17'])->sole();
    $sameDay = ($this->visits)(['2026-12-20', '2026-12-20'])->sortBy('id');
    $lookingForPro = ($this->visits)(['2026-12-22'], 'needs_pro')->sole();
    $later = ($this->visits)(['2026-12-24'])->sole();
    $cancelledLater = ($this->visits)(['2026-12-28'], 'cancelled')->sole();
    $nobodyCame = ($this->visits)(['2026-12-14'])->sole();
    $completed = ($this->visits)(['2026-12-07'], 'completed')->sole();
    Visit::factory()->on('2026-12-19')->create(); // someone else's

    Sanctum::actingAs($this->morgan);

    $this->getJson('/api/v1/visits')
        ->assertOk()
        ->assertJsonPath('data.*.id', [
            $today->id, ...$sameDay->pluck('id'), $lookingForPro->id, $later->id,
            $cancelledLater->id, $nobodyCame->id, $completed->id,
        ])
        ->assertJsonPath('meta', ['next_cursor' => null]);
});

it('counts today in each visit\'s own property zone', function () {
    $this->travelTo('2026-12-17 03:00:00'); // December 17 in UTC, still December 16 in Mexico City
    $dana = User::factory()->pro()->create();
    $mexico = Property::factory()->create(['timezone' => 'America/Mexico_City']);
    $utc = Property::factory()->create(['timezone' => 'UTC']);
    $visit = fn (Property $property, string $date) => Visit::factory()->for($dana, 'pro')->for($property->customer, 'customer')->for($property)->on($date)->create();
    $mexicoToday = $visit($mexico, '2026-12-16');
    $utcYesterday = $visit($utc, '2026-12-16');
    $utcToday = $visit($utc, '2026-12-17');

    Sanctum::actingAs($dana);

    $this->getJson('/api/v1/visits')->assertJsonPath('data.*.id', [$mexicoToday->id, $utcToday->id, $utcYesterday->id]);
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

it('pages 20 at a time when the page ends inside a day of upcoming visits', function () {
    $visits = ($this->visits)([...array_fill(0, 7, '2026-12-18'), ...array_fill(0, 7, '2026-12-19'), ...array_fill(0, 7, '2026-12-20')]);
    Sanctum::actingAs($this->morgan);

    $pages = ($this->pages)();

    expect(array_map('count', $pages))->toBe([20, 1])
        ->and(array_merge(...$pages))->toBe(($this->upcoming)($visits));
});

it('pages 20 at a time when the page ends inside a day of past visits', function () {
    $visits = ($this->visits)([...array_fill(0, 7, '2026-12-10'), ...array_fill(0, 7, '2026-12-11'), ...array_fill(0, 7, '2026-12-12')]);
    Sanctum::actingAs($this->morgan);

    $pages = ($this->pages)();

    expect(array_map('count', $pages))->toBe([20, 1])
        ->and(array_merge(...$pages))->toBe(($this->past)($visits));
});

it('pages across the change from upcoming to past visits', function () {
    $upcoming = ($this->visits)([...array_fill(0, 5, '2026-12-18'), ...array_fill(0, 5, '2026-12-19'), ...array_fill(0, 5, '2026-12-20')]);
    $past = ($this->visits)([...array_fill(0, 7, '2026-12-12'), ...array_fill(0, 3, '2026-12-11')]);
    Sanctum::actingAs($this->morgan);

    $pages = ($this->pages)();

    expect(array_map('count', $pages))->toBe([20, 5])
        ->and(array_merge(...$pages))->toBe([...($this->upcoming)($upcoming), ...($this->past)($past)]);
});

it('pages on when the first page ends exactly with the last upcoming visit', function () {
    $upcoming = ($this->visits)(array_fill(0, 20, '2026-12-18'));
    $past = ($this->visits)(array_fill(0, 3, '2026-12-12'));
    Sanctum::actingAs($this->morgan);

    $pages = ($this->pages)();

    expect(array_map('count', $pages))->toBe([20, 3])
        ->and(array_merge(...$pages))->toBe([...($this->upcoming)($upcoming), ...($this->past)($past)]);
});

it('refuses a cursor it did not make', function () {
    Sanctum::actingAs($this->morgan);

    $this->getJson('/api/v1/visits?cursor=not-a-cursor')
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors('cursor');
});

it('lists nothing for a pro with no visits', function () {
    Sanctum::actingAs(User::factory()->pro()->create());

    $this->getJson('/api/v1/visits')->assertOk()->assertExactJson(['data' => [], 'meta' => ['next_cursor' => null]]);
});
