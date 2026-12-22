<?php

use App\Actions\DiscardChangeDraft;
use App\Assistant\SchedulingAssistant;
use App\Models\AssistantMessage;
use App\Models\Handoff;
use Illuminate\Support\Facades\Http;
use Laravel\Ai\Responses\Data\ToolCall;
use Laravel\Sanctum\Sanctum;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;

// `offered_days` in the answer to a message (#71): the days the reply offers, for the chat's day
// chips. It sits behind its own switch, and the reply is the same with it or without it.

const OFFER = 'Thursday, December 24 is your date now. The weekend options are Saturday, December 26 and Sunday, December 27. Which one would you like?';

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make(); // Thursday, December 24, with Dana Fields
    AssistantScene::enable($this->scene->customer);
    config(['patchwell.flags.assistant_days' => true]);
    Http::preventStrayRequests();
    Sanctum::actingAs($this->scene->customer);
    $this->list = new ToolCall('call_list', 'list_move_options', []);
    $this->send = function (array $steps) {
        SchedulingAssistant::fake($steps)->preventStrayPrompts();

        return $this->postJson("/api/v1/visits/{$this->scene->visit->id}/assistant/messages", ['body' => 'The weekend works better'])->assertOk();
    };
});

it('sends the days the reply offers, each as the pickers draw it, and never the visit’s own day', function () {
    $response = ($this->send)([$this->list, OFFER]);

    expect($response->json('data.reply'))->toBe(OFFER)
        ->and($response->json('data.offered_days'))->toBe([
            'reply' => 'Thursday, December 24 is your date now. Which one would you like?',
            'options' => [
                ['id' => 'pd_'.$this->scene->days['2026-12-26']->id, 'date' => '2026-12-26', 'label' => 'Saturday, December 26', 'parts' => ['weekday' => 'Sat', 'day' => '26', 'month' => 'December']],
                ['id' => 'pd_'.$this->scene->days['2026-12-27']->id, 'date' => '2026-12-27', 'label' => 'Sunday, December 27', 'parts' => ['weekday' => 'Sun', 'day' => '27', 'month' => 'December']],
            ],
        ]);
});

it('saves the whole reply, so the model reads what it wrote', function () {
    ($this->send)([$this->list, OFFER]);

    expect(AssistantMessage::query()->where('role', 'assistant')->pluck('body')->all())->toBe([OFFER]);
});

it('sends none while a draft waits, or once this message asked for a person', function (string $tool) {
    $arguments = $tool === 'draft_move'
        ? ['option_id' => 'pd_'.$this->scene->days['2026-12-26']->id]
        : ['reason' => 'asked_for_person'];

    $response = ($this->send)([$this->list, new ToolCall('call_2', $tool, $arguments), OFFER]);

    expect($response->json('data.offered_days'))->toBeNull()
        ->and($response->json('data.draft') !== null || Handoff::query()->exists())->toBeTrue();
})->with(['draft_move', 'hand_off_to_person']);

it('leaves out the day the customer just turned down', function () {
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    app(DiscardChangeDraft::class)->handle($draft, $this->scene->customer);

    $response = ($this->send)([$this->list, 'You turned down Saturday, December 26. Sunday, December 27 is open too.']);

    expect($response->json('data.offered_days.options.*.date'))->toBe(['2026-12-27']);
});

it('is not in the answer while its switch is off', function () {
    config(['patchwell.flags.assistant_days' => false]);

    expect(($this->send)([$this->list, OFFER])->json('data'))->toBe(['reply' => OFFER, 'draft' => null, 'handed_off' => false]);
});
