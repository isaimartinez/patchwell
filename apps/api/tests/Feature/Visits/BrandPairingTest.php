<?php

use App\Models\User;
use App\Models\Visit;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

// Criterion 5: a visit's customer and pro always have the same brand. The database holds it, so
// every writer obeys it: Actions, the seeder, factories and any later ticket that assigns a pro.
// Each refused write runs in its own savepoint, because PostgreSQL ends the test's transaction at
// the first error.

it('copies the customer\'s brand onto a new visit', function () {
    $customer = User::factory()->create(['brand' => 'quillmoor']);
    $pro = User::factory()->pro()->create(['brand' => 'quillmoor']);

    $visit = Visit::factory()->for($customer, 'customer')->for($pro, 'pro')->create();

    expect($visit->fresh()?->brand)->toBe('quillmoor');
});

it('refuses a visit whose pro is of another brand', function () {
    $customer = User::factory()->create(['brand' => 'patchwell']);
    $pro = User::factory()->pro()->create(['brand' => 'quillmoor']);

    expect(fn () => DB::transaction(fn () => Visit::factory()->for($customer, 'customer')->for($pro, 'pro')->create()))
        ->toThrow(QueryException::class);
    expect(Visit::query()->count())->toBe(0);
});

it('refuses to assign a pro of another brand to an existing visit', function () {
    $visit = Visit::factory()->needsPro()->create();
    $otherBrand = User::factory()->pro()->create(['brand' => 'quillmoor']);
    $sameBrand = User::factory()->pro()->create(['brand' => 'patchwell']);

    expect(fn () => DB::transaction(fn () => DB::table('visits')->where('id', $visit->id)->update(['pro_id' => $otherBrand->id])))
        ->toThrow(QueryException::class);

    DB::table('visits')->where('id', $visit->id)->update(['pro_id' => $sameBrand->id]);
    expect($visit->fresh()?->pro_id)->toBe($sameBrand->id);
});

it('refuses to move a visit to another brand while its people stay', function () {
    $visit = Visit::factory()->create();

    expect(fn () => DB::transaction(fn () => DB::table('visits')->where('id', $visit->id)->update(['brand' => 'quillmoor'])))
        ->toThrow(QueryException::class);
});

it('keeps a visit with no pro', function () {
    $visit = Visit::factory()->needsPro()->create();

    expect($visit->fresh()?->pro_id)->toBeNull();
});
