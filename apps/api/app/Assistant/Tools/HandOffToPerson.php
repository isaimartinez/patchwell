<?php

declare(strict_types=1);

namespace App\Assistant\Tools;

use App\Actions\RequestPerson;
use App\Assistant\AssistantRun;
use App\Assistant\ToolError;
use App\Enums\HandoffReason;
use App\Exceptions\VisitNotMovable;
use App\Http\Resources\VisitResource;
use App\Models\Visit;
use Illuminate\Contracts\JsonSchema\JsonSchema;

/** `hand_off_to_person(reason)`: the same Action as the "Ask for a person" button, with `via: assistant`. */
final class HandOffToPerson implements AssistantTool
{
    public function __construct(private readonly RequestPerson $requestPerson) {}

    public function name(): string
    {
        return 'hand_off_to_person';
    }

    public function description(): string
    {
        return 'Ask a person to read this chat. Use it when the customer asks for a person, wants to cancel, complains, or needs something you cannot do.';
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'reason' => $schema->string()->enum(array_column(HandoffReason::cases(), 'value'))->description('Why a person is needed')->required(),
        ];
    }

    public function call(AssistantRun $run, array $input): array
    {
        $reason = is_string($input['reason'] ?? null) ? HandoffReason::tryFrom($input['reason']) : null;

        return $this->handOff($run, $reason ?? HandoffReason::Other);
    }

    /** @return array<string, mixed> */
    public function handOff(AssistantRun $run, HandoffReason $reason): array
    {
        $visit = Visit::query()->with(VisitResource::WITH)->findOrFail($run->visit->id);

        try {
            $this->requestPerson->handle($visit, $run->customer, $reason, via: 'assistant');
        } catch (VisitNotMovable) {
            return ToolError::VisitNotMovable->result();
        }
        $run->recordHandoff();

        return [
            'handed_off' => true,
            'next_step' => 'Tell the customer a person will read this chat, so they won’t have to repeat it.',
        ];
    }
}
