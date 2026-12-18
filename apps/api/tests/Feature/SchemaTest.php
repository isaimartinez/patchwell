<?php

use App\Models\ProDay;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

// Constraints from docs/system-design.md, section 6. They hold even when the code has a bug.

it('never lets a pro day go over capacity or below zero', function (int $booked) {
    $day = ProDay::factory()->create(['capacity' => 2, 'booked' => 2]);

    expect(fn () => DB::table('pro_days')->where('id', $day->id)->update(['booked' => $booked]))
        ->toThrow(QueryException::class);
})->with([3, -1]);

it('keeps one counter per pro and day', function () {
    $day = ProDay::factory()->create();

    expect(fn () => ProDay::factory()->create(['pro_id' => $day->pro_id, 'date' => $day->date->toDateString()]))
        ->toThrow(QueryException::class);
});

it('keeps one idempotency key per user', function () {
    $user = User::factory()->create();
    $row = ['user_id' => $user->id, 'key' => 'k', 'fingerprint' => 'f', 'created_at' => now()];
    DB::table('idempotency_keys')->insert($row);

    expect(fn () => DB::table('idempotency_keys')->insert($row))->toThrow(QueryException::class);
});

it('gives every user the patchwell brand unless told otherwise', function () {
    $id = DB::table('users')->insertGetId(['name' => 'N', 'email' => 'n@patchwell.test', 'password' => 'x']);

    expect(DB::table('users')->find($id))->brand->toBe('patchwell')->role->toBe('customer');
});

// Criterion 5: sign-in names are unique per brand, not across brands.
it('allows one email once per brand', function () {
    $row = fn (string $brand) => ['name' => 'N', 'email' => 'n@example.test', 'password' => 'x', 'brand' => $brand];
    DB::table('users')->insert($row('patchwell'));
    DB::table('users')->insert($row('quillmoor'));

    expect(fn () => DB::table('users')->insert($row('quillmoor')))->toThrow(QueryException::class);
});

it('stores when a handoff was made, and nothing about updates', function () {
    expect(Schema::hasColumn('handoffs', 'created_at'))->toBeTrue()
        ->and(Schema::hasColumn('handoffs', 'updated_at'))->toBeFalse();
});

function proposalRow(string $visitId, int $proId, string $status = 'pending'): array
{
    return [
        'id' => strtolower((string) Str::ulid()),
        'visit_id' => $visitId,
        'pro_id' => $proId,
        'missed_date' => '2026-12-24',
        'reason' => 'equipment',
        'status' => $status,
        'expires_at' => now()->addDay(),
        'created_at' => now(),
        'updated_at' => now(),
    ];
}

it('keeps one open proposal per visit, and any number of closed ones', function () {
    $visit = Visit::factory()->create();
    DB::table('reschedule_proposals')->insert(proposalRow($visit->id, $visit->pro_id, 'withdrawn'));
    DB::table('reschedule_proposals')->insert(proposalRow($visit->id, $visit->pro_id, 'withdrawn'));
    DB::table('reschedule_proposals')->insert(proposalRow($visit->id, $visit->pro_id));

    expect(fn () => DB::table('reschedule_proposals')->insert(proposalRow($visit->id, $visit->pro_id)))
        ->toThrow(QueryException::class);
});

it('never offers the same day twice in one proposal', function () {
    $visit = Visit::factory()->create();
    $proposal = proposalRow($visit->id, $visit->pro_id);
    DB::table('reschedule_proposals')->insert($proposal);
    $day = ProDay::factory()->create(['pro_id' => $visit->pro_id]);
    $option = fn () => ['id' => strtolower((string) Str::ulid()), 'proposal_id' => $proposal['id'], 'pro_day_id' => $day->id];
    DB::table('proposal_options')->insert($option());

    expect(fn () => DB::table('proposal_options')->insert($option()))->toThrow(QueryException::class);
});

it('indexes proposals by status and deadline, for the expiry sweep', function () {
    $columns = collect(Schema::getIndexes('reschedule_proposals'))->pluck('columns')->all();

    expect($columns)->toContain(['status', 'expires_at']);
});

// The assistant (#16): its messages and its drafts.

function draftRow(Visit $visit, string $status = 'pending'): array
{
    $day = ProDay::query()->where('pro_id', $visit->pro_id)->first() ?? ProDay::factory()->create(['pro_id' => $visit->pro_id]);

    return [
        'id' => strtolower((string) Str::ulid()),
        'visit_id' => $visit->id,
        'pro_day_id' => $day->id,
        'proposal_option_id' => null,
        'option_id' => 'pd_'.$day->id,
        'visit_version' => 1,
        'status' => $status,
        'expires_at' => now()->addMinutes(15),
        'created_at' => now(),
        'updated_at' => now(),
    ];
}

it('keeps one pending draft per visit, and any number of closed ones', function () {
    $visit = Visit::factory()->create();
    DB::table('change_drafts')->insert(draftRow($visit, 'discarded'));
    DB::table('change_drafts')->insert(draftRow($visit, 'expired'));
    DB::table('change_drafts')->insert(draftRow($visit, 'confirmed'));
    DB::table('change_drafts')->insert(draftRow($visit));
    DB::table('change_drafts')->insert(draftRow(Visit::factory()->create())); // another visit's

    expect(fn () => DB::table('change_drafts')->insert(draftRow($visit)))->toThrow(QueryException::class);
});

it('stores the assistant\'s messages by visit and time, and nothing about updates', function () {
    expect(Schema::getColumnListing('assistant_messages'))->toEqualCanonicalizing(['id', 'visit_id', 'role', 'body', 'created_at'])
        ->and(collect(Schema::getIndexes('assistant_messages'))->pluck('columns')->all())->toContain(['visit_id', 'created_at']);
});

it('ties a draft to its visit, its day and, when it answers a proposal, the proposal\'s option', function () {
    expect(Schema::getColumnListing('change_drafts'))->toEqualCanonicalizing([
        'id', 'visit_id', 'pro_day_id', 'proposal_option_id', 'option_id', 'visit_version', 'status', 'expires_at', 'created_at', 'updated_at',
    ]);
    expect(collect(Schema::getForeignKeys('change_drafts'))->pluck('foreign_table', 'columns.0')->sortKeys()->all())->toBe([
        'pro_day_id' => 'pro_days', 'proposal_option_id' => 'proposal_options', 'visit_id' => 'visits',
    ]);
});
