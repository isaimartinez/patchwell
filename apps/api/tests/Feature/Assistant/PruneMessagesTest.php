<?php

use App\Models\AssistantMessage;
use App\Models\Visit;
use Illuminate\Console\Scheduling\Schedule;

// Criterion 9 and design section 9, "Privacy": messages are deleted after 30 days by the daily
// `model:prune` that routes/console.php already schedules.

it('deletes messages older than 30 days and keeps the rest', function () {
    $this->travelTo('2026-12-17 18:00:00');
    $visit = Visit::factory()->create();
    $message = fn (string $at) => AssistantMessage::query()->create([
        'visit_id' => $visit->id, 'role' => 'customer', 'body' => 'Can we do Saturday?', 'created_at' => $at,
    ]);
    $old = $message('2026-11-17 17:59:59');
    $edge = $message('2026-11-17 18:00:01');
    $new = $message('2026-12-17 17:00:00');

    $this->artisan('model:prune', ['--model' => [AssistantMessage::class]])->assertSuccessful();

    expect(AssistantMessage::query()->pluck('id')->sort()->values()->all())->toBe(collect([$edge->id, $new->id])->sort()->values()->all())
        ->and(AssistantMessage::query()->find($old->id))->toBeNull();
});

it('is pruned by the daily model:prune, which finds the model on its own', function () {
    $events = collect(app(Schedule::class)->events())->filter(fn ($event) => str_contains((string) $event->command, 'model:prune'));

    expect($events)->toHaveCount(1)
        ->and($events->first()->expression)->toBe('0 0 * * *');

    // With no --model, model:prune looks in app/Models for Prunable models.
    $this->travelTo('2026-12-17 18:00:00');
    $visit = Visit::factory()->create();
    AssistantMessage::query()->create(['visit_id' => $visit->id, 'role' => 'assistant', 'body' => 'Old.', 'created_at' => '2026-10-01 00:00:00']);

    $this->artisan('model:prune')->assertSuccessful();

    $this->assertDatabaseCount('assistant_messages', 0);
});
