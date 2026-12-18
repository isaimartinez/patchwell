<?php

declare(strict_types=1);

namespace App\Assistant\Tools;

use App\Actions\CreateChangeDraft;
use App\Assistant\AssistantRun;
use App\Assistant\ToolError;
use App\Enums\VisitStatus;
use App\Models\Visit;
use App\Visits\DateLabels;
use App\Visits\VisitActions;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\JsonSchema\JsonSchema;

/**
 * `draft_move(option_id)`: prepares a change the customer confirms with a tap. It only takes an
 * id a tool offered in this run (criterion 1), so a made-up id, another visit's id or one from an
 * earlier message is `option_not_offered`. Nothing moves here (design, section 9, rule 5).
 */
final class DraftMove implements AssistantTool
{
    /** The server's line on every draft (rule 7). */
    public const LINE = 'Nothing has changed yet.';

    public function __construct(
        private readonly CreateChangeDraft $create,
        private readonly VisitActions $actions,
    ) {}

    public function name(): string
    {
        return 'draft_move';
    }

    public function description(): string
    {
        return 'Prepare moving the visit to one option. The customer must tap to confirm it; nothing changes before that. Send an option_id exactly as a tool gave it to you in this conversation.';
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'option_id' => $schema->string()->description('An option id exactly as received, such as pd_… or po_…')->required(),
        ];
    }

    public function call(AssistantRun $run, array $input): array
    {
        return $this->draft($run, is_string($input['option_id'] ?? null) ? $input['option_id'] : '');
    }

    /** @return array<string, mixed> */
    public function draft(AssistantRun $run, string $optionId): array
    {
        $option = $run->offered($optionId);
        if ($option === null) {
            return ToolError::OptionNotOffered->result();
        }

        // Read again: the visit may have changed since the run started.
        $visit = Visit::query()->with(['property', 'pro'])->findOrFail($run->visit->id);
        if ($visit->status !== VisitStatus::Scheduled || $visit->pro === null || $this->actions->datePassed($visit, CarbonImmutable::now())) {
            return ToolError::VisitNotMovable->result();
        }

        $this->create->handle($visit, $run->customer, $option);
        $run->recordDraft();

        return [
            'draft' => [
                'from' => DateLabels::day($visit->scheduled_date),
                'to' => DateLabels::day($option->date),
                'pro_first_name' => $visit->pro->firstName(),
                'line' => self::LINE,
            ],
            'next_step' => 'Tell the customer the change is ready below. Nothing moves until they tap to confirm it.',
        ];
    }
}
