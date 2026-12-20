<?php

use Illuminate\Support\Facades\DB;
use Tests\Support\RaceDatabase;

// Criterion 8 of #18: docs/metrics/reschedule-handshake.sql, run as is on the demo seed. It is
// written for PostgreSQL (date arithmetic and a median), so it runs where the races run. The seed's
// history customer in each brand (DemoSeeder::history) gives each half known visits:
//
// Moves inside the window, by original date (days from today):
//   -20 moved and completed in time; -7 moved then cancelled, on the 7-day line so it counts;
//   -19 moved 23 days ago, then a proposal 21 days ago, accepted and completed in time: counted
//   once, here; -3 moved and completed, too recent, so it is left out.
// Proposals: -25 accepted, completed on day +7, in time; -14 expired, taken by the spare pro and
//   completed; -12 declined and never taken; -30 withdrawn, the date kept and completed; -28
//   accepted and completed on day +9, too late.
//
// The guardrail, per proposal: accepted after 3, 1 and 5 hours, taken by another pro 27 hours
// after it was made, one declined and never taken, the withdrawn one left out, and the open
// proposal of row 5 that the seed makes today, still unresolved.

beforeEach(function () {
    RaceDatabase::require();

    $this->travelTo('2026-12-17 18:00:00'); // 12:00 on Thursday, December 17 in Mexico City
    $this->seed();
});

afterEach(function () {
    if (DB::connection()->getDriverName() === 'pgsql') {
        $this->truncateTablesForAllConnections();
    }
});

/** @return list<string> the metric, then the guardrail */
function handshakeQueries(): array
{
    $sql = (string) file_get_contents(base_path('../../docs/metrics/reschedule-handshake.sql'));
    $queries = array_values(array_filter(array_map('trim', preg_split('/;\s*$/m', $sql) ?: []), fn (string $query) => $query !== ''));
    expect($queries)->toHaveCount(2);

    return $queries;
}

/** @return list<array{string, string, int, int, float}> brand, half, visits, completed in time, share */
function handshakeMetric(string $today, string $from = '2026-11-01 00:00:00', string $to = '2026-12-18 00:00:00'): array
{
    return collect(DB::select(handshakeQueries()[0], ['today' => $today, 'from' => $from, 'to' => $to]))
        ->map(fn (object $row) => [$row->brand, $row->half, (int) $row->visits, (int) $row->completed_in_time, round((float) $row->share, 3)])
        ->all();
}

it('splits the visits a pro tried to move into moves and proposals, and leaves out the last 7 days', function () {
    expect(handshakeMetric('2026-12-17'))->toBe([
        ['patchwell', 'moves_inside_window', 3, 2, 0.667],
        ['patchwell', 'proposals', 5, 3, 0.6],
        ['patchwell', 'total', 8, 5, 0.625],
        ['quillmoor', 'moves_inside_window', 3, 2, 0.667],
        ['quillmoor', 'proposals', 5, 3, 0.6],
        ['quillmoor', 'total', 8, 5, 0.625],
    ]);
});

it('counts the recent visit once its original date is 7 days before today', function () {
    // Four days later, the visit three days old is seven days old. Row 5's visit, in five days, is
    // still left out.
    expect(handshakeMetric('2026-12-21'))->toBe([
        ['patchwell', 'moves_inside_window', 4, 3, 0.75],
        ['patchwell', 'proposals', 5, 3, 0.6],
        ['patchwell', 'total', 9, 6, 0.667],
        ['quillmoor', 'moves_inside_window', 4, 3, 0.75],
        ['quillmoor', 'proposals', 5, 3, 0.6],
        ['quillmoor', 'total', 9, 6, 0.667],
    ]);
});

it('counts a visit in the period of its first attempt only', function () {
    // From November 25: the visit moved 23 days ago is left out, though its proposal of 21 days ago
    // is inside the period. Left: moved -20 (in time), moved -7 (cancelled), expired -14 (in time)
    // and declined -12.
    expect(handshakeMetric('2026-12-17', from: '2026-11-25 00:00:00'))->toBe([
        ['patchwell', 'moves_inside_window', 2, 1, 0.5],
        ['patchwell', 'proposals', 2, 1, 0.5],
        ['patchwell', 'total', 4, 2, 0.5],
        ['quillmoor', 'moves_inside_window', 2, 1, 0.5],
        ['quillmoor', 'proposals', 2, 1, 0.5],
        ['quillmoor', 'total', 4, 2, 0.5],
    ]);
});

it('gives the median hours to a confirmed date and the unresolved share, by brand', function () {
    $rows = collect(DB::select(handshakeQueries()[1], ['from' => '2026-11-01 00:00:00', 'to' => '2026-12-18 00:00:00']))
        ->map(fn (object $row) => [
            $row->brand, (int) $row->proposals, (int) $row->confirmed, (int) $row->unresolved,
            round((float) $row->unresolved_share, 3), round((float) $row->median_hours_to_confirmed, 1),
        ])
        ->all();

    // Confirmed after 1, 3, 5 and 27 hours: the median is 4. Unresolved: the declined one never
    // taken, and row 5's open proposal.
    expect($rows)->toBe([
        ['patchwell', 6, 4, 2, 0.333, 4.0],
        ['quillmoor', 6, 4, 2, 0.333, 4.0],
    ]);
});
