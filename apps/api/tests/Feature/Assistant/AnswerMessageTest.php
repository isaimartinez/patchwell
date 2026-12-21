<?php

use App\Actions\AnswerMessage;
use App\Assistant\AssistantRun;
use App\Assistant\FixedReplies;
use App\Assistant\SchedulingAssistant;
use App\Exceptions\AssistantUnavailable;
use App\Http\Resources\VisitResource;
use App\Models\AssistantMessage;
use App\Models\Handoff;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Laravel\Ai\Ai;
use Laravel\Ai\Events\ToolInvoked;
use Laravel\Ai\Gateway\StepResult;
use Laravel\Ai\Messages\AssistantMessage as ModelAssistantMessage;
use Laravel\Ai\Messages\UserMessage;
use Laravel\Ai\PendingStep;
use Laravel\Ai\Prompts\AgentPrompt;
use Laravel\Ai\Responses\Data\ToolCall;
use Laravel\Pennant\Feature;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;
use Tests\Support\RefusingGateway;

// The run behind POST /visits/{visit}/assistant/messages (design, section 9), through the
// library's real tool loop with its fake model: tool calls are scripted, nothing leaves the
// machine and no key is read (criteria 1, 5 and 9). 18:00 UTC is 12:00 in Mexico City.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make(); // Thursday, December 24, with Dana
    AssistantScene::enable($this->scene->customer);
    config(['ai.providers.anthropic.key' => null]);
    Http::preventStrayRequests();

    // list_move_options arrives with #15. Until then each run offers Saturday the 26th here.
    $this->saturday = 'pd_'.$this->scene->days['2026-12-26']->id;
    $this->app->resolving(AssistantRun::class, fn (AssistantRun $run) => $run->offer($this->saturday, $this->scene->days['2026-12-26']->id, null, '2026-12-26'));

    $this->answer = fn (string $body = 'Thursday is bad for me. Is Saturday free?') => app(AnswerMessage::class)
        ->handle($this->scene->visit->load(VisitResource::WITH), $this->scene->customer, $body);
    $this->call = fn (string $name, array $arguments = []) => new ToolCall('call_'.$name, $name, $arguments);
});

it('runs the tools the model asks for, saves the draft and both messages, and moves nothing', function () {
    SchedulingAssistant::fake([
        ($this->call)('get_visit'),
        ($this->call)('draft_move', ['option_id' => $this->saturday]),
        'Saturday, December 26 works for Dana. Tap below to switch.',
    ])->preventStrayPrompts();
    $results = [];
    Event::listen(ToolInvoked::class, function (ToolInvoked $event) use (&$results) {
        $results[$event->tool->name()] = json_decode($event->result, true);
    });

    $answer = ($this->answer)();

    expect($answer->reply)->toBe('Saturday, December 26 works for Dana. Tap below to switch.')
        ->and($answer->draft?->option_id)->toBe($this->saturday)
        ->and($answer->handedOff)->toBeFalse()
        ->and($results['get_visit']['scheduled_date']['label'])->toBe('Thursday, December 24')
        ->and($results['draft_move']['draft']['to'])->toBe('Saturday, December 26');

    expect(AssistantMessage::query()->orderBy('id')->get()->map(fn ($message) => [$message->role->value, $message->body])->all())->toBe([
        ['customer', 'Thursday is bad for me. Is Saturday free?'],
        ['assistant', 'Saturday, December 26 works for Dana. Tap below to switch.'],
    ]);
    expect($this->scene->fresh()->scheduled_date->toDateString())->toBe('2026-12-24');
    SchedulingAssistant::assertPromptedTimes(1);
});

it('asks the model set in config, through Anthropic, with the customer\'s words and the run\'s time', function () {
    config(['patchwell.assistant.model' => 'claude-sonnet-5-5']);
    SchedulingAssistant::fake(['Which day works better for you?'])->preventStrayPrompts();

    ($this->answer)('Can we move it?');

    SchedulingAssistant::assertPrompted(fn (AgentPrompt $prompt) => $prompt->prompt === 'Can we move it?'
        && $prompt->model === 'claude-sonnet-5-5'
        && $prompt->provider->name() === 'anthropic'
        && $prompt->timeout === 20);
});

it('answers option_not_offered to a made-up id and saves no draft', function () {
    SchedulingAssistant::fake([
        ($this->call)('draft_move', ['option_id' => 'pd_01kmadeup0000000000000000']),
        'Sorry, that day is not available.',
    ])->preventStrayPrompts();
    $results = [];
    Event::listen(ToolInvoked::class, function (ToolInvoked $event) use (&$results) {
        $results[] = json_decode($event->result, true);
    });

    $answer = ($this->answer)();

    expect($results)->toBe([['error' => 'option_not_offered', 'next_step' => 'Call list_move_options and use one of those ids.']])
        ->and($answer->draft)->toBeNull();
    $this->assertDatabaseCount('change_drafts', 0);
});

it('answers a call to a tool it does not have with its list of tools, and carries on', function () {
    SchedulingAssistant::fake([
        ($this->call)('confirm_move', ['option_id' => $this->saturday]),
        'I can’t confirm it for you. Tap the button below.',
    ])->preventStrayPrompts();

    expect(($this->answer)()->reply)->toBe('I can’t confirm it for you. Tap the button below.');
    $this->assertDatabaseCount('change_drafts', 0);
});

it('answers 503 and keeps only the customer\'s message when the run fails with nothing saved', function (Closure $fake) {
    $fake($this);

    expect(fn () => ($this->answer)())->toThrow(AssistantUnavailable::class);

    expect(AssistantMessage::query()->get()->map(fn ($message) => $message->role->value)->all())->toBe(['customer']);
    $this->assertDatabaseCount('change_drafts', 0);
    $this->assertDatabaseCount('handoffs', 0);
})->with([
    'the model fails' => [fn ($test) => SchedulingAssistant::fake([fn () => throw new RuntimeException('overloaded')])->preventStrayPrompts()],
    'empty text' => [fn ($test) => SchedulingAssistant::fake([''])->preventStrayPrompts()],
    'only spaces' => [fn ($test) => SchedulingAssistant::fake(["  \n "])->preventStrayPrompts()],
    'out of steps' => [fn ($test) => SchedulingAssistant::fake(array_fill(0, 6, new ToolCall('call_get_visit', 'get_visit', [])))->preventStrayPrompts()],
    'a refusal' => [fn ($test) => Ai::textProvider('anthropic')->useTextGateway((new RefusingGateway(['I can’t help with that.']))->preventStrayPrompts())],
    'past 20 seconds' => [fn ($test) => SchedulingAssistant::fake([function () use ($test) {
        $test->travel(21)->seconds();

        return 'Saturday works.';
    }])->preventStrayPrompts()],
]);

it('answers with the fixed sentence when the run fails after it saved a draft', function (Closure $last) {
    SchedulingAssistant::fake([
        ($this->call)('draft_move', ['option_id' => $this->saturday]),
        $last($this),
    ])->preventStrayPrompts();

    $answer = ($this->answer)();

    expect($answer->reply)->toBe('I prepared the change below. Nothing has changed yet.')
        ->and($answer->reply)->toBe(FixedReplies::DRAFT)
        ->and($answer->draft?->option_id)->toBe($this->saturday);
    expect(AssistantMessage::query()->orderBy('id')->pluck('body')->all())->toBe(['Thursday is bad for me. Is Saturday free?', FixedReplies::DRAFT]);
})->with([
    'empty text' => [fn () => ''],
    'the model fails' => [fn () => fn () => throw new RuntimeException('overloaded')],
    'past 20 seconds' => [fn ($test) => function () use ($test) {
        $test->travel(21)->seconds();

        return 'Done.';
    }],
]);

it('answers with the handoff sentence when a person was asked for, even with a draft', function (bool $draftFirst) {
    $calls = [($this->call)('hand_off_to_person', ['reason' => 'asked_for_person'])];
    if ($draftFirst) {
        array_unshift($calls, ($this->call)('draft_move', ['option_id' => $this->saturday]));
    }
    SchedulingAssistant::fake([...$calls, ''])->preventStrayPrompts();

    $answer = ($this->answer)('I want a person.');

    expect($answer->reply)->toBe('I asked a person to read this chat. You won’t have to repeat it.')
        ->and($answer->reply)->toBe(FixedReplies::HANDOFF)
        ->and($answer->handedOff)->toBeTrue();
    expect(Handoff::query()->sole()->via)->toBe('assistant');
})->with([
    'a handoff' => [false],
    'a draft, then a handoff' => [true],
]);

it('sends the last 10 messages as history, oldest first, without the new one', function () {
    foreach (range(1, 12) as $i) {
        AssistantMessage::query()->create([
            'visit_id' => $this->scene->visit->id,
            'role' => $i % 2 === 1 ? 'customer' : 'assistant',
            'body' => "message {$i}",
            'created_at' => CarbonImmutable::parse('2026-12-17 17:00:00')->addMinutes($i),
        ]);
    }
    // Another visit's conversation never joins.
    $other = ProposalScene::make();
    AssistantMessage::query()->create(['visit_id' => $other->visit->id, 'role' => 'customer', 'body' => 'other visit', 'created_at' => '2026-12-17 17:59:00']);
    SchedulingAssistant::fake(['Which day works better for you?'])->preventStrayPrompts();

    ($this->answer)('message 13');

    SchedulingAssistant::assertPrompted(function (AgentPrompt $prompt) {
        $history = array_map(fn ($message) => [$message::class, $message->content], [...$prompt->agent->messages()]);

        return $prompt->prompt === 'message 13' && $history === array_map(
            fn (int $i) => [$i % 2 === 1 ? UserMessage::class : ModelAssistantMessage::class, "message {$i}"],
            range(3, 12),
        );
    });
});

it('starts the history with a customer\'s message', function () {
    foreach (['assistant', 'customer', 'assistant'] as $i => $role) {
        AssistantMessage::query()->create(['visit_id' => $this->scene->visit->id, 'role' => $role, 'body' => "message {$i}", 'created_at' => CarbonImmutable::parse('2026-12-17 17:00:00')->addMinutes($i)]);
    }
    SchedulingAssistant::fake(['Which day works better for you?'])->preventStrayPrompts();

    ($this->answer)();

    SchedulingAssistant::assertPrompted(fn (AgentPrompt $prompt) => array_map(fn ($message) => $message->content, [...$prompt->agent->messages()]) === ['message 1', 'message 2']);
});

it('ends the run once its time is up, and gives each request only the seconds left', function () {
    $run = AssistantScene::run($this->scene);
    $agent = new SchedulingAssistant($run);
    $step = fn (?int $timeout) => new PendingStep(1, false, 'anthropic', 'claude-haiku-5-5', null, [], [], null, null, timeout: $timeout);
    $sent = null;
    $next = function (PendingStep $step) use (&$sent) {
        $sent = $step;

        return StepResult::stop();
    };
    $middleware = $agent->middleware()[0];

    $this->travel(14500)->milliseconds();
    $middleware($step(20), $next);
    expect($sent?->timeout)->toBe(6)->and($sent?->number)->toBe(1);

    $this->travel(5500)->milliseconds();
    $sent = null;
    expect($middleware($step(20), $next)->stopped())->toBeTrue()->and($sent)->toBeNull();
});

it('refuses to answer when the customer cannot write to the assistant, and saves nothing', function () {
    config(['patchwell.flags.scheduling_assistant' => false]);
    Feature::flushCache(); // a new request starts with Pennant's memory empty
    SchedulingAssistant::fake()->preventStrayPrompts();

    expect(fn () => ($this->answer)())->toThrow(AssistantUnavailable::class);

    $this->assertDatabaseCount('assistant_messages', 0);
    SchedulingAssistant::assertNeverPrompted();
});

// The plan: the instructions name the customer's brand once #14 is in (#14 merged first).
it('names the customer\'s brand in its instructions', function () {
    $run = AssistantScene::run($this->scene);
    expect((new SchedulingAssistant($run))->instructions())->toStartWith('You are the scheduling assistant of Patchwell, a lawn care service.');

    $run->customer->brand = 'quillmoor';
    expect((new SchedulingAssistant($run))->instructions())
        ->toStartWith('You are the scheduling assistant of Quillmoor, a lawn care service.')
        ->not->toContain('Patchwell');
});

// PR C: in the first real run, Haiku asked before preparing a day outside the pro's window, which
// the customer may pick (rule 6), and missed vague-earlier three times in three.
it('tells the model a day outside the customer\'s window is still the customer\'s to pick, and to prepare it', function () {
    expect((new SchedulingAssistant(AssistantScene::run($this->scene)))->instructions())
        ->toContain('- A day with inside_window false is still the customer\'s to pick. When it is the day they asked for, prepare it with draft_move');
});
