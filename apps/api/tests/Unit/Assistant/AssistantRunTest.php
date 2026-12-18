<?php

use App\Assistant\AssistantRun;
use App\Assistant\ToolError;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Tests\TestCase;

uses(TestCase::class);

// One customer message is one run (design, section 9). The run remembers the option ids it
// offered, so the model can only draft one of those (criterion 1), and keeps one deadline for
// the whole answer (criterion 5).

function newRun(string $now = '2026-12-17 18:00:00'): AssistantRun
{
    return new AssistantRun(new Visit, new User, CarbonImmutable::parse($now, 'UTC'));
}

it('knows exactly the option ids it offered', function () {
    $run = newRun();
    $run->offer('pd_01kday26', '01kday26', null, '2026-12-26');
    $run->offer('po_01kopt28', '01kday28', '01kopt28', '2026-12-28');

    expect($run->offered('pd_01kday26'))
        ->optionId->toBe('pd_01kday26')
        ->proDayId->toBe('01kday26')
        ->proposalOptionId->toBeNull()
        ->and($run->offered('pd_01kday26')->date->toDateString())->toBe('2026-12-26')
        ->and($run->offered('po_01kopt28'))->proposalOptionId->toBe('01kopt28');

    foreach (['pd_01kday27', 'PD_01KDAY26', ' pd_01kday26', 'pd_01kday26 ', '01kday26', 'po_01kday26', ''] as $id) {
        expect($run->offered($id))->toBeNull();
    }
});

it('offers nothing until a tool offers it', function () {
    expect(newRun()->offered('pd_01kday26'))->toBeNull();
});

it('keeps one deadline for the whole answer, counted from the start', function () {
    $run = newRun();

    expect($run->deadline->toIso8601ZuluString())->toBe('2026-12-17T18:00:20Z')
        ->and($run->pastDeadline(CarbonImmutable::parse('2026-12-17 18:00:19.9', 'UTC')))->toBeFalse()
        ->and($run->pastDeadline(CarbonImmutable::parse('2026-12-17 18:00:20', 'UTC')))->toBeTrue()
        ->and($run->secondsLeft(CarbonImmutable::parse('2026-12-17 18:00:00', 'UTC')))->toBe(20)
        ->and($run->secondsLeft(CarbonImmutable::parse('2026-12-17 18:00:14.5', 'UTC')))->toBe(6)
        ->and($run->secondsLeft(CarbonImmutable::parse('2026-12-17 18:00:25', 'UTC')))->toBe(0);
});

it('reads its time from config', function () {
    config(['patchwell.assistant.seconds' => 5]);

    expect(newRun()->deadline->toIso8601ZuluString())->toBe('2026-12-17T18:00:05Z');
});

it('remembers whether it saved a draft or asked for a person', function () {
    $run = newRun();
    expect($run->savedDraft())->toBeFalse()->and($run->handedOff())->toBeFalse();

    $run->recordDraft();
    $run->recordHandoff();

    expect($run->savedDraft())->toBeTrue()->and($run->handedOff())->toBeTrue();
});

it('gives the model four error codes, each with its next step', function () {
    expect(array_map(fn (ToolError $error) => $error->result(), ToolError::cases()))->toBe([
        ['error' => 'option_not_offered', 'next_step' => 'Call list_move_options and use one of those ids.'],
        ['error' => 'option_unavailable', 'next_step' => 'The day filled up. List the options again.'],
        ['error' => 'visit_not_movable', 'next_step' => 'Explain that it cannot be changed here and offer a person.'],
        ['error' => 'temporary_problem', 'next_step' => 'Apologize and offer the buttons.'],
    ]);
});
