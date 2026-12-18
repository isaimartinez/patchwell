<?php

use App\Assistant\SchedulingAssistant;
use App\Features\SchedulingAssistant as SchedulingAssistantFlag;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;

// Criterion 6: the assistant ships behind `scheduling-assistant`, turned off. With it off nobody
// can write to it, and a draft made before can still be read and confirmed (design, section 13).

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    SchedulingAssistant::fake()->preventStrayPrompts();
    Sanctum::actingAs($this->scene->customer);
});

it('answers 503 assistant_unavailable and saves nothing when the switch is off', function () {
    Feature::for($this->scene->customer)->activate(SchedulingAssistantFlag::class);
    config(['patchwell.flags.scheduling_assistant' => false]);
    Feature::flushCache(); // a new request starts with Pennant's memory empty

    $this->postJson("/api/v1/visits/{$this->scene->visit->id}/assistant/messages", ['body' => 'Can we do Saturday?'])
        ->assertStatus(503)
        ->assertHeader('Content-Type', 'application/problem+json')
        ->assertJson(['status' => 503, 'code' => 'assistant_unavailable', 'title' => 'The assistant can’t answer right now. Nothing has changed.']);

    $this->assertDatabaseCount('assistant_messages', 0);
    $this->assertDatabaseCount('analytics_events', 0);
    SchedulingAssistant::assertNeverPrompted();
});

it('answers 503 when the customer does not have the flag', function () {
    config(['patchwell.flags.scheduling_assistant' => true]);

    $this->postJson("/api/v1/visits/{$this->scene->visit->id}/assistant/messages", ['body' => 'Can we do Saturday?'])
        ->assertStatus(503)
        ->assertJson(['code' => 'assistant_unavailable']);

    $this->assertDatabaseCount('assistant_messages', 0);
    SchedulingAssistant::assertNeverPrompted();
});

it('still shows the conversation and the pending draft once the switch is off', function () {
    AssistantScene::enable($this->scene->customer);
    $draft = AssistantScene::draft($this->scene, '2026-12-26');
    config(['patchwell.flags.scheduling_assistant' => false]);
    Feature::flushCache(); // else Pennant answers from the value it stored when the flag was turned on

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}/assistant/messages")
        ->assertOk()
        ->assertJsonPath('data.messages', [])
        ->assertJsonPath('data.draft.id', $draft->id)
        ->assertJsonPath('data.draft.to.date', '2026-12-26')
        ->assertJsonPath('data.handed_off', false);
});
