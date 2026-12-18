<?php

use App\Analytics\Analytics;
use App\Enums\DraftStatus;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;

// POST /change-drafts/{draft}/discard, "Not this" on the draft card (design, sections 4 and 7).
// A draft is closed once, by UPDATE ... WHERE status = 'pending' AND expires_at > now
// (criterion 3).

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->draft = AssistantScene::draft($this->scene, '2026-12-26');
    Sanctum::actingAs($this->scene->customer);
    $this->discard = fn (?string $key = null, ?string $id = null) => $this->postJson(
        '/api/v1/change-drafts/'.($id ?? $this->draft->id).'/discard', [], ['Idempotency-Key' => $key ?? (string) Str::uuid()],
    );
});

it('closes the draft, writes the event, and moves nothing', function () {
    ($this->discard)()
        ->assertOk()
        ->assertJsonPath('data.id', $this->draft->id)
        ->assertJsonPath('data.status', 'discarded')
        ->assertJsonPath('data.to.date', '2026-12-26')
        ->assertJsonPath('data.line', 'Nothing has changed yet.');

    expect($this->draft->fresh()->status)->toBe(DraftStatus::Discarded)
        ->and($this->scene->fresh()->scheduled_date->toDateString())->toBe('2026-12-24');

    $event = DB::table('analytics_events')->sole();
    expect($event->name)->toBe('Change Draft Discarded')
        ->and($event->user_id)->toBe($this->scene->customer->id)
        ->and($event->brand)->toBe('patchwell')
        ->and(json_decode($event->properties, true))->toBe(['visit_id' => $this->scene->visit->id, 'draft_id' => $this->draft->id]);
});

it('answers a retry with the same key with the saved response, and discards once', function () {
    $key = (string) Str::uuid();
    $first = ($this->discard)($key)->assertOk();

    ($this->discard)($key)
        ->assertOk()
        ->assertHeader('Idempotent-Replayed', 'true')
        ->assertExactJson($first->json());

    expect(DB::table('analytics_events')->count())->toBe(1);
});

it('needs an Idempotency-Key', function () {
    $this->postJson("/api/v1/change-drafts/{$this->draft->id}/discard")
        ->assertStatus(400)
        ->assertJson(['code' => 'idempotency_key_required']);

    expect($this->draft->fresh()->status)->toBe(DraftStatus::Pending);
});

it('answers 409 draft_closed with the visit when the draft is already closed or late', function (?DraftStatus $status, int $minutes) {
    if ($status !== null) {
        DB::table('change_drafts')->where('id', $this->draft->id)->update(['status' => $status->value]);
    }
    $this->travel($minutes)->minutes();

    ($this->discard)()
        ->assertConflict()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 409, 'code' => 'draft_closed', 'title' => 'This change is closed, so nothing moved.'])
        ->assertJsonPath('visit.id', $this->scene->visit->id)
        ->assertJsonPath('visit.scheduled_date.date', '2026-12-24');

    expect($this->draft->fresh()->status)->toBe($status ?? DraftStatus::Pending);
    $this->assertDatabaseCount('analytics_events', 0);
    $this->assertDatabaseCount('idempotency_keys', 0);
})->with([
    'confirmed' => [DraftStatus::Confirmed, 0],
    'discarded' => [DraftStatus::Discarded, 0],
    'expired' => [DraftStatus::Expired, 0],
    'past its 15 minutes' => [null, 15],
]);

it('looks like a missing draft to anyone else', function () {
    Sanctum::actingAs(User::factory()->create());

    ($this->discard)()->assertNotFound()->assertJson(['code' => 'not_found']);
    ($this->discard)(id: '01kmissing00000000000000000')->assertNotFound();
    expect($this->draft->fresh()->status)->toBe(DraftStatus::Pending);
});

it('is for the customer: the visit\'s pro gets 403 wrong_role', function () {
    Sanctum::actingAs($this->scene->pro);

    ($this->discard)()->assertForbidden()->assertJson(['code' => 'wrong_role']);
    expect($this->draft->fresh()->status)->toBe(DraftStatus::Pending);
});

it('needs a token', function () {
    $this->app['auth']->forgetGuards();

    $this->postJson("/api/v1/change-drafts/{$this->draft->id}/discard", [], ['Authorization' => '', 'Idempotency-Key' => (string) Str::uuid()])
        ->assertUnauthorized();
});

it('still works with the assistant switched off', function () {
    config(['patchwell.flags.scheduling_assistant' => false]);

    ($this->discard)()->assertOk()->assertJsonPath('data.status', 'discarded');
});

it('keeps the draft open and no key when the event cannot be written', function () {
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    ($this->discard)()->assertServerError()->assertJson(['code' => 'server_error'])->assertDontSee('analytics is down');

    expect($this->draft->fresh()->status)->toBe(DraftStatus::Pending);
    $this->assertDatabaseCount('idempotency_keys', 0);
});
