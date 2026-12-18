<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;

// The assistant's metric (design, section 12): docs/metrics/scheduling-assistant.sql, run as is
// on known events. Of the visits the assistant reached in [from, to), the share with a confirmed
// draft and no person requested on any channel, by brand.

function metricEvent(string $name, string $visit, string $at, string $brand = 'patchwell', array $more = []): void
{
    DB::table('analytics_events')->insert([
        'name' => $name,
        'user_id' => User::query()->value('id'),
        'brand' => $brand,
        'properties' => json_encode(['visit_id' => $visit] + $more),
        'occurred_at' => $at,
    ]);
}

it('gives the share of reached visits completed without a person, by brand', function () {
    User::factory()->create();
    $in = '2026-12-10 12:00:00';

    // patchwell: five visits reached, one completed without a person.
    metricEvent('Change Draft Created', 'a', $in);
    metricEvent('Change Draft Confirmed', 'a', '2026-12-10 12:05:00');              // completed
    metricEvent('Change Draft Created', 'b', $in);                                   // never confirmed
    metricEvent('Person Requested', 'c', $in, more: ['reason' => 'complaint', 'via' => 'assistant']);
    metricEvent('Change Draft Created', 'd', $in);
    metricEvent('Change Draft Confirmed', 'd', $in);
    metricEvent('Person Requested', 'd', $in, more: ['reason' => 'other', 'via' => 'buttons']); // a person after all
    metricEvent('Change Draft Created', 'g', '2026-12-31 23:00:00');
    metricEvent('Change Draft Confirmed', 'g', '2027-01-01 00:00:00');             // confirmed after the period
    metricEvent('Change Draft Created', 'g', $in);
    // Not reached: only the button, or only before the period.
    metricEvent('Person Requested', 'e', $in, more: ['reason' => 'other', 'via' => 'buttons']);
    metricEvent('Change Draft Created', 'f', '2026-11-30 23:59:59');
    metricEvent('Change Draft Confirmed', 'f', $in);
    // Another brand.
    metricEvent('Change Draft Created', 'h', $in, 'test_brand');
    metricEvent('Change Draft Confirmed', 'h', $in, 'test_brand');

    $sql = file_get_contents(base_path('../../docs/metrics/scheduling-assistant.sql'));
    $rows = collect(DB::select($sql, ['from' => '2026-12-01 00:00:00', 'to' => '2027-01-01 00:00:00']))
        ->map(fn ($row) => [$row->brand, (int) $row->visits, (int) $row->completed_without_person, round((float) $row->share, 3)])
        ->all();

    expect($rows)->toBe([
        ['patchwell', 5, 1, 0.2],
        ['test_brand', 1, 1, 1.0],
    ]);
});

it('counts nothing in a period with no events', function () {
    $sql = file_get_contents(base_path('../../docs/metrics/scheduling-assistant.sql'));

    expect(DB::select($sql, ['from' => '2026-12-01 00:00:00', 'to' => '2027-01-01 00:00:00']))->toBe([]);
});
