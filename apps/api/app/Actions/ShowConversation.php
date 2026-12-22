<?php

declare(strict_types=1);

namespace App\Actions;

use App\Assistant\Conversation;
use App\Enums\DraftStatus;
use App\Exceptions\VisitNotMovable;
use App\Http\Resources\ChangeDraftResource;
use App\Http\Resources\VisitResource;
use App\Models\AssistantMessage;
use App\Models\ChangeDraft;
use App\Models\Handoff;
use App\Models\Visit;
use App\Visits\MoveOptions;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * The visit's conversation: the last messages, the draft the customer can still confirm, and
 * whether a person was asked for. It checks no flag, so a draft made before the assistant was
 * switched off can still be confirmed (design, section 13, "Rollback").
 */
final class ShowConversation
{
    public function __construct(private readonly MoveOptions $options) {}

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

    /**
     * The pending draft the customer can still confirm: in time, made at the visit's current
     * version, and for an option MoveOptions still lists. A late or stale one is not shown, and
     * showing writes nothing: the confirm closes it or answers 409.
     */
    public function draft(Visit $visit): ?ChangeDraft
    {
        $now = CarbonImmutable::now();
        $draft = ChangeDraft::query()->with(ChangeDraftResource::WITH)->where('visit_id', $visit->id)->openAt($now)->first();
        if ($draft === null) {
            return null;
        }

        $visit = Visit::query()->with(VisitResource::WITH)->findOrFail($visit->id);
        if ($draft->visit_version !== $visit->version) {
            return null;
        }

        try {
            return $this->options->lists($visit, $visit->customer, $draft->option_id, $now) ? $draft : null;
        } catch (VisitNotMovable) {
            return null;
        }
    }

    /**
     * The last draft, when the customer turned it down and the visit has not changed since. An
     * older one says nothing: a draft is also closed as discarded when a newer one replaces it.
     */
    public function turnedDown(Visit $visit): ?ChangeDraft
    {
        $last = ChangeDraft::query()->with('proDay')->where('visit_id', $visit->id)->orderByDesc('created_at')->orderByDesc('id')->first();

        return $last?->status === DraftStatus::Discarded && $last->visit_version === $visit->version ? $last : null;
    }

    /** Any handoff, from the button or the assistant. */
    public function handedOff(Visit $visit): bool
    {
        return Handoff::query()->where('visit_id', $visit->id)->exists();
    }
}
