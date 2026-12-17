<?php

use App\Models\ProDay;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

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

it('stores when a handoff was made, and nothing about updates', function () {
    expect(Schema::hasColumn('handoffs', 'created_at'))->toBeTrue()
        ->and(Schema::hasColumn('handoffs', 'updated_at'))->toBeFalse();
});
