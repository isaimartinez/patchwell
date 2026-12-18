<?php

declare(strict_types=1);

namespace App\Actions;

use App\Assistant\AssistantAnswer;
use App\Assistant\AssistantRun;
use App\Assistant\FixedReplies;
use App\Assistant\SchedulingAssistant;
use App\Enums\MessageRole;
use App\Enums\VisitAction;
use App\Exceptions\AssistantUnavailable;
use App\Models\AssistantMessage;
use App\Models\User;
use App\Models\Visit;
use App\Visits\VisitActions;
use Laravel\Ai\Messages\AssistantMessage as ModelAssistantMessage;
use Laravel\Ai\Messages\Message;
use Laravel\Ai\Messages\UserMessage;
use Laravel\Ai\Responses\AgentResponse;
use Laravel\Ai\Responses\Data\FinishReason;
use Throwable;

/**
 * Answers one customer message (design, sections 8 and 9). The message is saved on its own first,
 * so no transaction stays open while the model runs, and it stays even if the run fails. The
 * tools save drafts and handoffs in their own transactions. A run that fails, refuses, gives no
 * text or ends after the deadline gives a fixed sentence when it saved something, and a 503 when
 * it did not.
 */
final class AnswerMessage
{
    public function __construct(
        private readonly VisitActions $actions,
        private readonly ShowConversation $conversation,
    ) {}

    /** Needs the visit with `VisitResource::WITH` loaded. */
    public function handle(Visit $visit, User $customer, string $body): AssistantAnswer
    {
        if (! $this->actions->for($visit, $customer, now())->allows(VisitAction::MessageAssistant)) {
            throw new AssistantUnavailable;
        }

        $history = $this->history($visit);
        $this->save($visit, MessageRole::Customer, $body);

        // Made by the container, so a test can offer options before #15 adds list_move_options.
        $run = app()->make(AssistantRun::class, ['visit' => $visit, 'customer' => $customer]);
        $response = $this->run($run, $history, $body);
        $text = $response === null ? '' : trim($response->text);

        if ($text === '' || $this->refused($response) || $run->pastDeadline()) {
            $text = match (true) {
                $run->handedOff() => FixedReplies::HANDOFF,
                $run->savedDraft() => FixedReplies::DRAFT,
                default => throw new AssistantUnavailable,
            };
        }
        $this->save($visit, MessageRole::Assistant, $text);

        return new AssistantAnswer($text, $this->conversation->draft($visit), $this->conversation->handedOff($visit), $response?->usage);
    }

    /** @param  list<Message>  $history */
    private function run(AssistantRun $run, array $history, string $body): ?AgentResponse
    {
        try {
            return (new SchedulingAssistant($run, $history))->prompt($body);
        } catch (Throwable $e) {
            report($e);

            return null;
        }
    }

    /** The Anthropic gateway reports `stop_reason: refusal` as a content filter. */
    private function refused(?AgentResponse $response): bool
    {
        return $response?->steps->last()?->finishReason === FinishReason::ContentFilter;
    }

    /**
     * The earlier messages, oldest first, starting with one of the customer's: the model's
     * history opens with the user's turn.
     *
     * @return list<Message>
     */
    private function history(Visit $visit): array
    {
        return $this->conversation->messages($visit)
            ->skipUntil(fn (AssistantMessage $message) => $message->role === MessageRole::Customer)
            ->map(fn (AssistantMessage $message): Message => $message->role === MessageRole::Customer
                ? new UserMessage($message->body)
                : new ModelAssistantMessage($message->body))
            ->values()
            ->all();
    }

    private function save(Visit $visit, MessageRole $role, string $body): void
    {
        AssistantMessage::query()->create(['visit_id' => $visit->id, 'role' => $role, 'body' => $body, 'created_at' => now()]);
    }
}
