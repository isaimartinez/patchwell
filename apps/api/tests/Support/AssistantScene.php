<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Assistant\AssistantRun;
use App\Enums\DraftStatus;
use App\Features\SchedulingAssistant;
use App\Models\ChangeDraft;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Models\User;
use Carbon\CarbonImmutable;
use Laravel\Pennant\Feature;

/**
 * The assistant on top of a ProposalScene: its switch and Morgan's flag, drafts written straight
 * to the table, and the days a run offered. The model is always the fake (design, section 5).
 */
final class AssistantScene
{
    /** Turns the global switch on and gives the customer the flag. */
    public static function enable(User $customer): void
    {
        config(['patchwell.flags.scheduling_assistant' => true]);
        Feature::for($customer)->activate(SchedulingAssistant::class);
    }

    /** A draft for one of Dana's days, as `draft_move` would leave it. */
    public static function draft(ProposalScene $scene, string $date, ?CarbonImmutable $expiresAt = null, DraftStatus $status = DraftStatus::Pending): ChangeDraft
    {
        $day = $scene->days[$date];

        return ChangeDraft::query()->create([
            'visit_id' => $scene->visit->id,
            'pro_day_id' => $day->id,
            'proposal_option_id' => null,
            'option_id' => 'pd_'.$day->id,
            'visit_version' => $scene->fresh()->version,
            'status' => $status,
            'expires_at' => $expiresAt ?? CarbonImmutable::now()->addMinutes(15),
        ]);
    }

    /** A draft for one of the proposal's dates, as `draft_move` would leave it. */
    public static function proposalDraft(ProposalScene $scene, RescheduleProposal $proposal, string $date): ChangeDraft
    {
        $option = $proposal->options()->with('proDay')->get()->firstOrFail(fn (ProposalOption $option) => $option->proDay->date->toDateString() === $date);

        return ChangeDraft::query()->create([
            'visit_id' => $scene->visit->id,
            'pro_day_id' => $option->pro_day_id,
            'proposal_option_id' => $option->id,
            'option_id' => $option->publicId(),
            'visit_version' => $scene->fresh()->version,
            'status' => DraftStatus::Pending,
            'expires_at' => CarbonImmutable::now()->addMinutes(15),
        ]);
    }

    /** A run on the scene's visit that offered these days as `pd_` options. */
    public static function run(ProposalScene $scene, string ...$dates): AssistantRun
    {
        $run = new AssistantRun($scene->fresh(), $scene->customer);
        foreach ($dates as $date) {
            $run->offer('pd_'.$scene->days[$date]->id, $scene->days[$date]->id, null, $date);
        }

        return $run;
    }
}
