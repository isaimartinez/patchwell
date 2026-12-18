<?php

use App\Actions\MoveVisit;
use App\Assistant\AssistantRun;
use App\Assistant\SchedulingAssistant;
use App\Enums\DraftStatus;
use App\Enums\HandoffReason;
use App\Models\AssistantMessage;
use App\Models\Handoff;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;
use Laravel\Ai\Responses\Data\ToolCall;
use Laravel\Sanctum\Sanctum;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;

// GET and POST /visits/{visit}/assistant/messages (design, section 7). A message takes no
// Idempotency-Key: it never changes a visit (criteria 1, 2, 5 and 6). 18:00 UTC is 12:00 in
// Mexico City.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make(); // Thursday, December 24, with Dana Fields
    AssistantScene::enable($this->scene->customer);
    Http::preventStrayRequests();
    SchedulingAssistant::fake(['Which day works better for you?'])->preventStrayPrompts();
    $this->url = "/api/v1/visits/{$this->scene->visit->id}/assistant/messages";
    Sanctum::actingAs($this->scene->customer);
});

function saturdayDraft(): array
{
    return [
        'status' => 'pending',
        'from' => ['date' => '2026-12-24', 'label' => 'Thursday, December 24', 'parts' => ['weekday' => 'Thu', 'day' => '24', 'month' => 'December']],
        'to' => ['date' => '2026-12-26', 'label' => 'Saturday, December 26', 'parts' => ['weekday' => 'Sat', 'day' => '26', 'month' => 'December']],
        'pro' => ['name' => 'Dana Fields', 'first_name' => 'Dana'],
        'line' => 'Nothing has changed yet.',
        'confirm_label' => 'Move to Saturday',
        'expires_at' => '2026-12-17T18:15:00Z',
    ];
}

it('answers a message with the reply, the draft card and whether a person was asked for, with no key', function () {
    $saturday = 'pd_'.$this->scene->days['2026-12-26']->id;
    $this->app->resolving(AssistantRun::class, fn (AssistantRun $run) => $run->offer($saturday, $this->scene->days['2026-12-26']->id, null, '2026-12-26'));
    SchedulingAssistant::fake([
        new ToolCall('call_1', 'draft_move', ['option_id' => $saturday]),
        'Saturday works for Dana. Tap below to switch.',
    ])->preventStrayPrompts();

    $response = $this->postJson($this->url, ['body' => '  Is Saturday free?  '])->assertOk();

    expect($response->json())->toBe(['data' => [
        'reply' => 'Saturday works for Dana. Tap below to switch.',
        'draft' => ['id' => $response->json('data.draft.id')] + saturdayDraft(),
        'handed_off' => false,
    ]]);
    expect(AssistantMessage::query()->orderBy('id')->pluck('body')->all())->toBe(['Is Saturday free?', 'Saturday works for Dana. Tap below to switch.']);
    $this->assertDatabaseCount('idempotency_keys', 0);
});

it('answers a message with no draft', function () {
    $this->postJson($this->url, ['body' => 'Can we move it?'])
        ->assertOk()
        ->assertExactJson(['data' => ['reply' => 'Which day works better for you?', 'draft' => null, 'handed_off' => false]]);
});

it('shows the last 10 messages oldest first, the open draft and whether a person was asked for', function () {
    foreach (range(1, 12) as $i) {
        AssistantMessage::query()->create([
            'visit_id' => $this->scene->visit->id,
            'role' => $i % 2 === 1 ? 'customer' : 'assistant',
            'body' => "message {$i}",
            'created_at' => CarbonImmutable::parse('2026-12-17 17:00:00')->addMinutes($i),
        ]);
    }
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    Handoff::query()->create(['visit_id' => $this->scene->visit->id, 'user_id' => $this->scene->customer->id, 'reason' => HandoffReason::AskedForPerson, 'via' => 'buttons']);

    $response = $this->getJson($this->url)->assertOk();

    expect($response->json('data.messages'))->toHaveCount(10)
        ->and($response->json('data.messages.0'))->toBe([
            'id' => AssistantMessage::query()->where('body', 'message 3')->value('id'),
            'role' => 'customer',
            'body' => 'message 3',
            'created_at' => '2026-12-17T17:03:00Z',
        ])
        ->and(array_column($response->json('data.messages'), 'body'))->toBe(array_map(fn ($i) => "message {$i}", range(3, 12)))
        ->and(array_column($response->json('data.messages'), 'role'))->toBe(array_map(fn ($i) => $i % 2 === 1 ? 'customer' : 'assistant', range(3, 12)))
        ->and($response->json('data.draft'))->toBe(['id' => $draft->id] + saturdayDraft())
        ->and($response->json('data.handed_off'))->toBeTrue();
});

it('shows an empty conversation', function () {
    $this->getJson($this->url)->assertOk()->assertExactJson(['data' => ['messages' => [], 'draft' => null, 'handed_off' => false]]);
});

it('leaves out a draft that is closed or past its 15 minutes', function (DraftStatus $status, int $minutes) {
    AssistantScene::draft($this->scene, '2026-12-26', status: $status);
    $this->travel($minutes)->minutes();

    $this->getJson($this->url)->assertOk()->assertJsonPath('data.draft', null);
})->with([
    'late' => [DraftStatus::Pending, 15],
    'confirmed' => [DraftStatus::Confirmed, 0],
    'discarded' => [DraftStatus::Discarded, 0],
    'expired' => [DraftStatus::Expired, 0],
]);

it('looks like a missing visit to anyone else', function (string $method) {
    Sanctum::actingAs(User::factory()->create());

    $this->json($method, $this->url, ['body' => 'Hi'])->assertNotFound()->assertJson(['code' => 'not_found']);
    $this->json($method, '/api/v1/visits/01kmissing00000000000000000/assistant/messages', ['body' => 'Hi'])->assertNotFound();
    $this->assertDatabaseCount('assistant_messages', 0);
})->with(['GET', 'POST']);

it('is for the customer: the pro gets 403 wrong_role', function (string $method) {
    Sanctum::actingAs($this->scene->pro);

    $this->json($method, $this->url, ['body' => 'Hi'])->assertForbidden()->assertJson(['code' => 'wrong_role']);
    $this->assertDatabaseCount('assistant_messages', 0);
})->with(['GET', 'POST']);

it('needs a token', function (string $method) {
    $this->app['auth']->forgetGuards();

    $this->json($method, $this->url, ['body' => 'Hi'], ['Authorization' => ''])->assertUnauthorized()->assertJson(['code' => 'unauthenticated']);
})->with(['GET', 'POST']);

it('takes a message of 1 to 500 characters, trimmed', function (mixed $body) {
    $this->postJson($this->url, ['body' => $body])
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors('body');

    $this->assertDatabaseCount('assistant_messages', 0);
    SchedulingAssistant::assertNeverPrompted();
})->with([
    '501 characters' => [str_repeat('a', 501)],
    'empty' => [''],
    'only spaces' => ['    '],
    'not text' => [['a']],
    'missing' => [null],
]);

it('takes exactly 500 characters', function () {
    $this->postJson($this->url, ['body' => str_repeat('a', 500)])->assertOk();
});

it('limits messages to 10 a minute per person, with Retry-After', function () {
    config(['patchwell.rate_limits.assistant_per_minute' => 2]);
    SchedulingAssistant::fake(fn () => 'Which day works better for you?')->preventStrayPrompts();

    $this->postJson($this->url, ['body' => 'One'])->assertOk();
    $this->postJson($this->url, ['body' => 'Two'])->assertOk();
    $this->postJson($this->url, ['body' => 'Three'])
        ->assertTooManyRequests()
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertHeader('Retry-After')
        ->assertJson(['code' => 'rate_limited']);

    $this->travel(61)->seconds();
    $this->postJson($this->url, ['body' => 'Four'])->assertOk();
    expect(config('patchwell.rate_limits.assistant_per_minute'))->toBe(2); // the limit is read per request
});

it('limits messages to 60 a day per person, counted apart from the minute', function () {
    config(['patchwell.rate_limits.assistant_per_day' => 2]);
    SchedulingAssistant::fake(fn () => 'Which day works better for you?')->preventStrayPrompts();

    $this->postJson($this->url, ['body' => 'One'])->assertOk();
    $this->travel(2)->minutes();
    $this->postJson($this->url, ['body' => 'Two'])->assertOk();
    $this->travel(2)->minutes();
    $this->postJson($this->url, ['body' => 'Three'])->assertTooManyRequests()->assertHeader('Retry-After');

    // Another customer has their own count.
    $other = ProposalScene::make();
    AssistantScene::enable($other->customer);
    Sanctum::actingAs($other->customer);
    $this->postJson("/api/v1/visits/{$other->visit->id}/assistant/messages", ['body' => 'One'])->assertOk();
});

it('reads the conversation under the reads limit, not the messages limit', function () {
    config(['patchwell.rate_limits.assistant_per_minute' => 1]);

    foreach (range(1, 3) as $i) {
        $this->getJson($this->url)->assertOk();
    }
});

it('answers 503 for a visit the assistant cannot help with, and keeps nothing', function (string $status) {
    Visit::query()->whereKey($this->scene->visit->id)->update(['status' => $status]);

    $this->postJson($this->url, ['body' => 'Hi'])->assertStatus(503)->assertJson(['code' => 'assistant_unavailable']);
    $this->assertDatabaseCount('assistant_messages', 0);
})->with(['completed', 'cancelled']);

it('answers 503 when the model fails, keeping only the customer\'s message', function () {
    SchedulingAssistant::fake([fn () => throw new RuntimeException('overloaded')])->preventStrayPrompts();

    $this->postJson($this->url, ['body' => 'Hi'])
        ->assertStatus(503)
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['code' => 'assistant_unavailable', 'title' => 'The assistant can’t answer right now. Nothing has changed.'])
        ->assertDontSee('overloaded');

    expect(AssistantMessage::query()->pluck('role')->map->value->all())->toBe(['customer']);
});

it('hides a draft that went stale, without closing it', function (Closure $change, string $method) {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    $change($this);

    $response = $method === 'GET' ? $this->getJson($this->url) : $this->postJson($this->url, ['body' => 'Is it still on?']);

    $response->assertOk()->assertJsonPath('data.draft', null);
    expect($draft->fresh()->status)->toBe(DraftStatus::Pending); // showing it writes nothing
})->with([
    'Dana proposed other dates' => [fn ($test) => $test->scene->propose(['2026-12-27', '2026-12-28'])],
    'the visit moved by the buttons' => [fn ($test) => app(MoveVisit::class)->handle($test->scene->fresh(), $test->scene->customer, 'pd_'.$test->scene->days['2026-12-27']->id)],
    'the draft\'s day filled up' => [fn ($test) => $test->scene->days['2026-12-26']->update(['booked' => 3])],
])->with(['GET', 'a reply to POST' => 'POST']);

it('keeps showing a draft for one of the open proposal\'s dates', function () {
    $proposal = $this->scene->propose();
    $draft = AssistantScene::proposalDraft($this->scene, $proposal, '2026-12-28');

    $this->getJson($this->url)->assertOk()->assertJsonPath('data.draft.id', $draft->id)->assertJsonPath('data.draft.to.date', '2026-12-28');
});
