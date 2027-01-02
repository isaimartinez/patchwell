<?php

use App\Actions\ListVisits;
use App\Enums\VisitStatus;
use App\Models\Property;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

// #105: when a visit's day ends in its property's zone it goes from upcoming to the rest, and
// the list reads zones only for the visits dated close to today.

const WHOLE_OFFSETS = [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6, -7, -8, -9, -10, -11, -12, -13, -14];

beforeEach(function () {
    $this->morgan = User::factory()->create();
    $this->dana = User::factory()->pro()->create();
    $this->at = fn (string $zone) => Property::factory()->for($this->morgan, 'customer')->create(['timezone' => $zone]);
    $this->visit = fn (Property $property, string $date, VisitStatus $status = VisitStatus::Scheduled) => Visit::factory()
        ->for($this->morgan, 'customer')->for($property)->on($date)
        ->create(['status' => $status, 'pro_id' => $status === VisitStatus::NeedsPro ? null : $this->dana->id]);
    // Every page of the person's list, as ids.
    $this->listed = function (User $user): array {
        $ids = [];
        $after = null;
        do {
            $page = app(ListVisits::class)->handle($user, $after);
            array_push($ids, ...array_column($page->visits, 'id'));
            $after = $page->next;
        } while ($after !== null);

        return $ids;
    };
    // The rule in plain PHP, one visit at a time: no SQL and no limits.
    $this->expected = function (User $user, Collection $visits): array {
        [$upcoming, $rest] = $visits
            ->filter(fn (Visit $visit) => ($user->isPro() ? $visit->pro_id : $visit->customer_id) === $user->id)
            ->partition(fn (Visit $visit) => in_array($visit->status, [VisitStatus::Scheduled, VisitStatus::NeedsPro], true)
                && $visit->scheduled_date->toDateString() >= (new DateTimeImmutable('@'.now()->getTimestamp()))
                    ->setTimezone(new DateTimeZone($visit->property->timezone))->format('Y-m-d'));

        return [
            ...$upcoming->sortBy([['scheduled_date', 'asc'], ['id', 'asc']])->pluck('id'),
            ...$rest->sortBy([['scheduled_date', 'desc'], ['id', 'desc']])->pluck('id'),
        ];
    };
});

it('agrees with the plain rule in every zone, at every hour of a day', function () {
    config(['patchwell.page_size' => 1000]);
    // `Etc/GMT+12` is UTC-12: the sign in these names is the other way round.
    $zones = [...array_map(fn (int $offset) => sprintf('Etc/GMT%+d', $offset), WHOLE_OFFSETS), 'Asia/Kathmandu', 'Pacific/Chatham', 'America/St_Johns'];
    foreach ($zones as $zone) {
        $property = ($this->at)($zone);
        foreach (range(14, 20) as $day) {
            ($this->visit)($property, "2026-12-{$day}");
        }
        if (in_array($zone, ['Etc/GMT+12', 'Etc/GMT+0', 'Etc/GMT-14'], true)) {
            foreach (range(14, 20) as $day) {
                foreach ([VisitStatus::NeedsPro, VisitStatus::Completed, VisitStatus::Cancelled] as $status) {
                    ($this->visit)($property, "2026-12-{$day}", $status);
                }
            }
        }
    }
    $visits = Visit::query()->with('property')->get();

    foreach (range(0, 23) as $hour) {
        $this->travelTo(CarbonImmutable::parse('2026-12-17 00:00:00')->addHours($hour));
        foreach ([$this->morgan, $this->dana] as $user) {
            expect(($this->listed)($user))->toBe(($this->expected)($user, $visits), "{$user->role->value} at ".now()->toDateTimeString());
        }
    }
});

it('moves a visit to the rest one second after its day ends', function (string $zone, string $day, string $later) {
    $property = ($this->at)($zone);
    $visit = ($this->visit)($property, $day)->id;
    $next = ($this->visit)($property, $later)->id;
    $midnight = CarbonImmutable::parse("{$day} 00:00:00", $zone)->addDay();

    $this->travelTo($midnight->subSecond());
    expect(($this->listed)($this->morgan))->toBe([$visit, $next]);

    $this->travelTo($midnight);
    expect(($this->listed)($this->morgan))->toBe([$next, $visit]);
})->with([
    'Mexico City' => ['America/Mexico_City', '2026-12-17', '2026-12-19'],
    'the first zone to end a day' => ['Pacific/Kiritimati', '2026-12-17', '2026-12-19'],
    'the last zone to end a day' => ['Etc/GMT+12', '2026-12-17', '2026-12-19'],
    'New York, a day of 23 hours' => ['America/New_York', '2027-03-14', '2027-03-16'],
    'New York, a day of 25 hours' => ['America/New_York', '2026-11-01', '2026-11-03'],
]);

it('repeats and skips nothing when a page ends among the days close to today', function () {
    config(['patchwell.page_size' => 2]);
    $this->travelTo('2026-12-17 11:30:00'); // the 16th in UTC-12, the 17th in Mexico City, the 18th in Kiritimati
    foreach (['Etc/GMT+12', 'America/Mexico_City', 'Pacific/Kiritimati'] as $zone) {
        $property = ($this->at)($zone);
        foreach (range(15, 19) as $day) {
            ($this->visit)($property, "2026-12-{$day}");
        }
    }

    expect(($this->listed)($this->morgan))->toBe(($this->expected)($this->morgan, Visit::query()->with('property')->get()));
});

it('lists each visit once when midnight passes while it answers', function () {
    $visit = ($this->visit)(($this->at)('America/Mexico_City'), '2026-12-17')->id;
    $this->travelTo(CarbonImmutable::parse('2026-12-17 23:59:59', 'America/Mexico_City'));
    $moved = false;
    DB::listen(function (QueryExecuted $query) use (&$moved) {
        // Between the upcoming visits and the rest.
        if (! $moved && str_contains($query->sql, 'order by "scheduled_date" asc')) {
            $moved = true;
            $this->travelTo(CarbonImmutable::parse('2026-12-18 00:00:00', 'America/Mexico_City'));
        }
    });

    expect(array_column(app(ListVisits::class)->handle($this->morgan)->visits, 'id'))->toBe([$visit])
        ->and($moved)->toBeTrue();
});

it('reads the zones of the visits close to today only', function () {
    $this->travelTo('2026-12-17 18:00:00'); // the 17th in UTC-12, the 18th in UTC+14
    ($this->visit)(($this->at)('Asia/Tokyo'), '2026-12-16');
    ($this->visit)(($this->at)('America/Mexico_City'), '2026-12-17');
    ($this->visit)(($this->at)('Europe/Paris'), '2026-12-18');
    /** @var list<QueryExecuted> $queries */
    $queries = [];
    DB::listen(function (QueryExecuted $query) use (&$queries) {
        $queries[] = $query;
    });

    app(ListVisits::class)->handle($this->morgan);

    $zones = array_filter($queries, fn (QueryExecuted $query) => preg_match('/^select [^*]*"timezone"/', $query->sql) === 1);
    expect($zones)->toHaveCount(1)
        ->and(array_column(DB::select(reset($zones)->sql, reset($zones)->bindings), 'timezone'))->toBe(['America/Mexico_City']);
});

it('covers every zone there is', function () {
    $outside = [];
    $read = 0;
    foreach (DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC) as $name) {
        try {
            $zone = new DateTimeZone($name);
        } catch (DateInvalidTimeZoneException) {
            continue; // Ubuntu's PHP also lists files that are not zones, such as "leapseconds".
        }
        $read++;
        foreach (range(0, 23) as $month) {
            $offset = (new DateTimeImmutable("first day of +{$month} months", $zone))->getOffset();
            if ($offset < -12 * 3600 || $offset > 14 * 3600) {
                $outside[$name] = $offset;
            }
        }
    }

    expect($outside)->toBe([])
        ->and($read)->toBeGreaterThan(400);
});
