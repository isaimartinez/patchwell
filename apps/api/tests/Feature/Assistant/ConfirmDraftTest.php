<?php

use App\Actions\CreateChangeDraft;
use App\Actions\DeclineProposal;
use App\Actions\MoveVisit;
use App\Analytics\Analytics;
use App\Assistant\OfferedOption;
use App\Assistant\Tools\DraftMove;
use App\Enums\DraftStatus;
use App\Models\ChangeDraft;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;

// POST /change-drafts/{draft}/confirm, the draft card's "Move to …" (design, sections 4, 7 and 9,
// rule 5). In one transaction the draft closes by UPDATE ... WHERE status = 'pending' AND
// expires_at > now, and the visit moves through #15's MoveVisit at the version the draft was made
// at, with via "assistant" (criteria 2, 3, 4 and 6). "Now" is Thursday, December 17, 2026 at
// 12:00 in Mexico City; Morgan's visit with Dana is on Thursday, December 24.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    Sanctum::actingAs($this->scene->customer);
    $this->confirm = fn (ChangeDraft|string $draft, ?string $key = null) => $this->postJson(
        '/api/v1/change-drafts/'.(is_string($draft) ? $draft : $draft->id).'/confirm', [], ['Idempotency-Key' => $key ?? (string) Str::uuid()],
    );
});

/** @return list<array{string, array<string, mixed>}> every event but the scene's own, in order */
function draftEvents(): array
{
    return DB::table('analytics_events')->whereNot('name', 'Reschedule Proposed')->orderBy('id')->get()
        ->map(fn ($event) => [$event->name, json_decode($event->properties, true)])->all();
}

/** The visit, Dana's days, the events and the keys are as they were, and the draft is still pending. */
function nothingConfirmed(ProposalScene $scene, ChangeDraft $draft, int $version = 1, array $booked = ['2026-12-24' => 1]): void
{
    $visit = $scene->fresh();
    expect($visit->scheduled_date->toDateString())->toBe('2026-12-24')
        ->and($visit->version)->toBe($version)
        ->and($scene->booked())->toBe($booked)
        ->and($draft->fresh()->status)->toBe(DraftStatus::Pending)
        ->and(draftEvents())->toBe([])
        ->and(DB::table('idempotency_keys')->count())->toBe(0);
}

it('moves the visit to the draft\'s day, closes the draft and answers with the moved visit', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');

    ($this->confirm)($draft)
        ->assertOk()
        ->assertJsonPath('data.id', $this->scene->visit->id)
        ->assertJsonPath('data.status', 'scheduled')
        ->assertJsonPath('data.scheduled_date', ['date' => '2026-12-26', 'label' => 'Saturday, December 26'])
        ->assertJsonPath('data.last_move.to.date', '2026-12-26')
        ->assertJsonPath('data.last_move.by', 'customer');

    expect($this->scene->fresh()->version)->toBe(2)
        ->and($this->scene->booked())->toBe(['2026-12-26' => 1])
        ->and($draft->fresh()->status)->toBe(DraftStatus::Confirmed)
        ->and(draftEvents())->toBe([
            ['Visit Moved', [
                'visit_id' => $this->scene->visit->id,
                'original_date' => '2026-12-26',
                'from' => '2026-12-24',
                'to' => '2026-12-26',
                'initiated_by' => 'customer',
                'inside_window' => false,
                'reason' => null,
                'via' => 'assistant',
            ]],
            ['Change Draft Confirmed', ['visit_id' => $this->scene->visit->id, 'draft_id' => $draft->id]],
        ]);
    expect(DB::table('analytics_events')->pluck('user_id')->unique()->all())->toBe([$this->scene->customer->id]);
});

it('accepts the proposal for one of its dates, with via assistant', function () {
    $proposal = $this->scene->propose(); // the 26th and the 28th
    $draft = AssistantScene::proposalDraft($this->scene, $proposal, '2026-12-28');

    ($this->confirm)($draft)->assertOk()->assertJsonPath('data.scheduled_date.date', '2026-12-28');

    expect($proposal->fresh()->status->value)->toBe('accepted')
        ->and($this->scene->booked())->toBe(['2026-12-28' => 1])
        ->and($draft->fresh()->status)->toBe(DraftStatus::Confirmed)
        ->and(collect(draftEvents())->map(fn ($event) => [$event[0], $event[1]['via'] ?? null])->all())->toBe([
            ['Reschedule Accepted', 'assistant'],
            ['Visit Moved', 'assistant'],
            ['Change Draft Confirmed', null],
        ]);
});

it('answers 409 visit_changed when the visit changed after the draft, and keeps the draft pending', function (Closure $change, int $version, array $booked) {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    $change($this);
    DB::table('analytics_events')->delete();

    ($this->confirm)($draft)
        ->assertConflict()
        ->assertJson(['status' => 409, 'code' => 'visit_changed'])
        ->assertJsonPath('visit.id', $this->scene->visit->id);

    nothingConfirmed($this->scene, $draft, $version, $booked);
})->with([
    // A pd_ draft cannot be confirmed during a proposal anyway; the version answers first.
    'Dana offered other dates' => [fn ($test) => $test->scene->propose(['2026-12-27', '2026-12-28']), 2, ['2026-12-24' => 1, '2026-12-27' => 1, '2026-12-28' => 1]],
    'its version went up' => [fn ($test) => Visit::query()->whereKey($test->scene->visit->id)->increment('version'), 2, ['2026-12-24' => 1]],
]);

it('answers 409 visit_changed when the visit moved after the draft by the buttons', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    app(MoveVisit::class)->handle($this->scene->fresh(), $this->scene->customer, 'pd_'.$this->scene->days['2026-12-27']->id);

    ($this->confirm)($draft)->assertConflict()->assertJson(['code' => 'visit_changed'])->assertJsonPath('visit.scheduled_date.date', '2026-12-27');

    expect($this->scene->fresh()->version)->toBe(2)
        ->and($this->scene->booked())->toBe(['2026-12-27' => 1])
        ->and($draft->fresh()->status)->toBe(DraftStatus::Pending);
});

it('answers 409 visit_changed for a proposal\'s date when the visit changed after the draft', function (Closure $change) {
    $proposal = $this->scene->propose();
    $draft = AssistantScene::proposalDraft($this->scene, $proposal, '2026-12-28');
    $change($this, $proposal);

    ($this->confirm)($draft)->assertConflict()->assertJson(['code' => 'visit_changed']);

    expect($draft->fresh()->status)->toBe(DraftStatus::Pending)
        ->and(DB::table('analytics_events')->whereIn('name', ['Reschedule Accepted', 'Visit Moved', 'Change Draft Confirmed'])->count())->toBe(0);
})->with([
    'its version went up' => [fn ($test) => Visit::query()->whereKey($test->scene->visit->id)->increment('version')],
    'the customer declined the proposal' => [fn ($test, $proposal) => app(DeclineProposal::class)->handle($proposal, $test->scene->customer)],
]);

it('answers 409 visit_changed for a proposal\'s date that is gone once a newer proposal replaced it', function () {
    $old = $this->scene->propose();
    $draft = AssistantScene::proposalDraft($this->scene, $old, '2026-12-28');
    DB::table('reschedule_proposals')->where('id', $old->id)->update(['status' => 'expired']); // as #18 will
    $this->scene->propose(['2026-12-27', '2026-12-29']); // the version moves, and the 28th is no longer offered

    ($this->confirm)($draft)->assertConflict()->assertJson(['code' => 'visit_changed']);

    expect($draft->fresh()->status)->toBe(DraftStatus::Pending)
        ->and($this->scene->fresh()->scheduled_date->toDateString())->toBe('2026-12-24');
});

it('answers 409 draft_closed when the draft is closed or late, and moves nothing', function (Closure $close) {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    $close($this, $draft);
    DB::table('analytics_events')->delete();
    $status = $draft->fresh()->status;

    ($this->confirm)($draft)
        ->assertConflict()
        ->assertJson(['status' => 409, 'code' => 'draft_closed', 'title' => 'This change is closed, so nothing moved.'])
        ->assertJsonPath('visit.scheduled_date.date', '2026-12-24');

    expect($draft->fresh()->status)->toBe($status)
        ->and($this->scene->fresh()->version)->toBe(1)
        ->and($this->scene->booked())->toBe(['2026-12-24' => 1])
        ->and(draftEvents())->toBe([])
        ->and(DB::table('idempotency_keys')->count())->toBe(0);
})->with([
    'confirmed' => [fn ($test, $draft) => $draft->update(['status' => DraftStatus::Confirmed])],
    'discarded' => [fn ($test, $draft) => $draft->update(['status' => DraftStatus::Discarded])],
    'expired' => [fn ($test, $draft) => $draft->update(['status' => DraftStatus::Expired])],
    'past its 15 minutes' => [fn ($test) => $test->travel(15)->minutes()],
    'replaced by a newer draft' => [function ($test) {
        AssistantScene::enable($test->scene->customer);
        app(CreateChangeDraft::class)->handle(
            $test->scene->fresh(), $test->scene->customer,
            new OfferedOption('pd_'.$test->scene->days['2026-12-27']->id, $test->scene->days['2026-12-27']->id, null, CarbonImmutable::parse('2026-12-27')),
        );
    }],
]);

it('answers 409 option_unavailable when the day filled up, and keeps the draft pending', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    $this->scene->days['2026-12-26']->update(['booked' => 3]);

    ($this->confirm)($draft)->assertConflict()->assertJson(['code' => 'option_unavailable']);

    nothingConfirmed($this->scene, $draft, booked: ['2026-12-24' => 1, '2026-12-26' => 3]);
});

it('still confirms with the assistant switched off', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    config(['patchwell.flags.scheduling_assistant' => false]);
    Feature::flushCache();

    ($this->confirm)($draft)->assertOk()->assertJsonPath('data.scheduled_date.date', '2026-12-26');
    expect($draft->fresh()->status)->toBe(DraftStatus::Confirmed);
});

it('answers a retry with the same key with the saved response, and moves once', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    $key = (string) Str::uuid();
    $first = ($this->confirm)($draft, $key)->assertOk();

    ($this->confirm)($draft, $key)
        ->assertOk()
        ->assertHeader('Idempotent-Replayed', 'true')
        ->assertExactJson($first->json());

    expect($this->scene->fresh()->version)->toBe(2)
        ->and(array_column(draftEvents(), 0))->toBe(['Visit Moved', 'Change Draft Confirmed']);
});

it('needs an Idempotency-Key', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');

    $this->postJson("/api/v1/change-drafts/{$draft->id}/confirm")->assertStatus(400)->assertJson(['code' => 'idempotency_key_required']);

    nothingConfirmed($this->scene, $draft);
});

it('keeps the draft pending, the visit and no key when the event cannot be written', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    $this->mock(Analytics::class)->shouldReceive('record')->andThrow(new RuntimeException('analytics is down'));

    ($this->confirm)($draft)->assertServerError()->assertJson(['code' => 'server_error'])->assertDontSee('analytics is down');

    nothingConfirmed($this->scene, $draft);
});

it('looks like a missing draft to anyone else', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    Sanctum::actingAs(User::factory()->create());

    ($this->confirm)($draft)->assertNotFound()->assertJson(['code' => 'not_found']);
    ($this->confirm)('01kmissing00000000000000000')->assertNotFound();

    nothingConfirmed($this->scene, $draft);
});

it('is for the customer: the visit\'s pro gets 403 wrong_role', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    Sanctum::actingAs($this->scene->pro);

    ($this->confirm)($draft)->assertForbidden()->assertJson(['code' => 'wrong_role']);

    nothingConfirmed($this->scene, $draft);
});

it('needs a token', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    $this->app['auth']->forgetGuards();

    $this->postJson("/api/v1/change-drafts/{$draft->id}/confirm", [], ['Authorization' => '', 'Idempotency-Key' => (string) Str::uuid()])
        ->assertUnauthorized();

    nothingConfirmed($this->scene, $draft);
});

// #14: the assistant works per brand. A Quillmoor customer's draft and its confirm write their
// events under Quillmoor.
it('writes every event of a Quillmoor customer\'s draft under quillmoor', function () {
    $scene = ProposalScene::make(brand: 'quillmoor');
    AssistantScene::enable($scene->customer);
    Sanctum::actingAs($scene->customer);
    $run = AssistantScene::run($scene, '2026-12-26');

    expect(app(DraftMove::class)->call($run, ['option_id' => 'pd_'.$scene->days['2026-12-26']->id]))->toHaveKey('draft');
    $draft = ChangeDraft::query()->where('visit_id', $scene->visit->id)->sole();

    ($this->confirm)($draft)->assertOk()->assertJsonPath('data.scheduled_date.date', '2026-12-26');

    expect(DB::table('analytics_events')->whereNot('name', 'Reschedule Proposed')->orderBy('id')->get(['name', 'brand'])
        ->map(fn ($event) => "{$event->name}: {$event->brand}")->all())->toBe([
            'Change Draft Created: quillmoor',
            'Visit Moved: quillmoor',
            'Change Draft Confirmed: quillmoor',
        ]);
});
