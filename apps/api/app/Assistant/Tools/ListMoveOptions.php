<?php

declare(strict_types=1);

namespace App\Assistant\Tools;

use App\Actions\ListMoveOptions as ListMoveOptionsAction;
use App\Assistant\AssistantRun;
use App\Assistant\ToolError;
use App\Exceptions\VisitNotMovable;
use App\Models\ProDay;
use App\Models\ProposalOption;
use App\Models\Visit;
use App\Visits\DateLabels;
use App\Visits\MoveOption;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\JsonSchema\JsonSchema;

/**
 * `list_move_options`: the days the customer can pick now, from the same list as the app's
 * "Change the date" (#15's MoveOptions): the open proposal's `po_` dates only, or else the pro's
 * days with room. Each id it shows is recorded in the run, and `draft_move` takes no other
 * (criterion 1). The labels are the server's (rule 4).
 */
final class ListMoveOptions implements AssistantTool
{
    public function __construct(private readonly ListMoveOptionsAction $list) {}

    public function name(): string
    {
        return 'list_move_options';
    }

    public function description(): string
    {
        return 'List the dates this visit can move to now, each with its option_id and its label. While the pro\'s proposal is open, only the dates the pro offered.';
    }

    public function schema(JsonSchema $schema): array
    {
        return [];
    }

    public function call(AssistantRun $run, array $input): array
    {
        // Read again: the visit may have changed since the run started.
        $visit = Visit::query()->with('pro')->findOrFail($run->visit->id);

        try {
            $options = $this->list->handle($visit, $run->customer);
        } catch (VisitNotMovable) {
            return ToolError::VisitNotMovable->result();
        }

        foreach ($options as $option) {
            $this->offer($run, $visit, $option);
        }

        return [
            'options' => array_map(fn (MoveOption $option) => [
                'option_id' => $option->id,
                'date' => $option->date->toDateString(),
                'label' => DateLabels::day($option->date),
                'inside_window' => $option->insideWindow,
            ], $options),
            'next_step' => $options === []
                ? 'No day has room. Say so plainly and offer a person.'
                : 'Offer these by their labels. To prepare one, send its option_id to draft_move.',
            ...$this->refused($visit, $options !== []),
        ];
    }

    /**
     * The days to come that the pro said they cannot make (#71). Without them the model can only say
     * such a day is not available, not why. Left out when there are none.
     *
     * @return array<string, mixed>
     */
    private function refused(Visit $visit, bool $hasOptions): array
    {
        $today = CarbonImmutable::now($visit->property->timezone)->toDateString();
        $dates = array_filter($visit->refused_dates ?? [], fn (string $date) => $date > $today);
        if ($dates === [] || $visit->pro === null) {
            return [];
        }
        sort($dates);
        $instead = $hasOptions ? 'name the two or three options closest to it, not all of them' : 'offer a person';

        return ['pro_cannot_make' => [
            'days' => array_map(fn (string $date) => ['date' => $date, 'label' => DateLabels::day(CarbonImmutable::parse($date))], $dates),
            'state' => "{$visit->pro->firstName()} said they cannot make these days, so they cannot be prepared. If the customer asks for one, say so in one sentence, then {$instead}.",
        ]];
    }

    /** Records the option with the day behind it: a `po_` id's day comes from the proposal. */
    private function offer(AssistantRun $run, Visit $visit, MoveOption $option): void
    {
        if (str_starts_with($option->id, ProposalOption::PREFIX)) {
            $proposalOption = $visit->proposal?->options->first(fn (ProposalOption $candidate) => $candidate->publicId() === $option->id);
            if ($proposalOption !== null) {
                $run->offer($option->id, $proposalOption->pro_day_id, $proposalOption->id, $option->date->toDateString());
            }

            return;
        }

        $run->offer($option->id, substr($option->id, strlen(ProDay::PREFIX)), null, $option->date->toDateString());
    }
}
