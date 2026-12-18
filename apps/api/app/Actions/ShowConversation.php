<?php

declare(strict_types=1);

namespace App\Actions;

use App\Assistant\Conversation;
use App\Http\Resources\ChangeDraftResource;
use App\Models\AssistantMessage;
use App\Models\ChangeDraft;
use App\Models\Handoff;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * The visit's conversation: the last messages, the draft the customer can still confirm, and
 * whether a person was asked for. It checks no flag, so a draft made before the assistant was
 * switched off can still be confirmed (design, section 13, "Rollback").
 */
final class ShowConversation
{
    public function handle(Visit $visit): Conversation
    {
        return new Conversation($this->messages($visit), $this->draft($visit), $this->handedOff($visit));
    }

    /** @return Collection<int, AssistantMessage> the last `history` messages, oldest first */
    public function messages(Visit $visit): Collection
    {
        return AssistantMessage::query()
            ->where('visit_id', $visit->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(config()->integer('patchwell.assistant.history'))
            ->get()
            ->reverse()
            ->values();
    }

    /** The pending draft still in time. A late one counts as closed even before it is marked. */
    public function draft(Visit $visit): ?ChangeDraft
    {
        return ChangeDraft::query()->with(ChangeDraftResource::WITH)->where('visit_id', $visit->id)->openAt(CarbonImmutable::now())->first();
    }

    /** Any handoff, from the button or the assistant. */
    public function handedOff(Visit $visit): bool
    {
        return Handoff::query()->where('visit_id', $visit->id)->exists();
    }
}
