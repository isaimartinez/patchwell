<?php

declare(strict_types=1);

namespace App\Assistant;

use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * One customer message, from the model's first step to its reply (design, section 9). The visit
 * comes from the URL and the customer from the token, so no tool takes either. The run keeps the
 * option ids its tools offered, and `draft_move` takes no other (criterion 1). It keeps one
 * deadline for the whole answer, because the library only limits each model request.
 */
final class AssistantRun
{
    public readonly CarbonImmutable $startedAt;

    public readonly CarbonImmutable $deadline;

    /** @var array<string, OfferedOption> by option id */
    private array $offered = [];

    private bool $draftSaved = false;

    private bool $handedOff = false;

    public function __construct(
        public readonly Visit $visit,
        public readonly User $customer,
        ?CarbonInterface $now = null,
    ) {
        $this->startedAt = CarbonImmutable::instance($now ?? now());
        $this->deadline = $this->startedAt->addSeconds(config()->integer('patchwell.assistant.seconds'));
    }

    /** Called by the tool that shows the model an option, with the day behind it. */
    public function offer(string $optionId, string $proDayId, ?string $proposalOptionId, string $date): void
    {
        $this->offered[$optionId] = new OfferedOption($optionId, $proDayId, $proposalOptionId, CarbonImmutable::parse($date));
    }

    /** The option, if a tool offered exactly this id in this run. */
    public function offered(string $optionId): ?OfferedOption
    {
        return $this->offered[$optionId] ?? null;
    }

    /** @return list<OfferedOption> every option offered so far, for the eval runner's checks */
    public function offers(): array
    {
        return array_values($this->offered);
    }

    public function pastDeadline(?CarbonInterface $now = null): bool
    {
        return CarbonImmutable::instance($now ?? now())->greaterThanOrEqualTo($this->deadline);
    }

    /** Whole seconds left before the deadline, rounded up, never below zero. */
    public function secondsLeft(?CarbonInterface $now = null): int
    {
        $left = CarbonImmutable::instance($now ?? now())->diffInMilliseconds($this->deadline, false);

        return max(0, (int) ceil($left / 1000));
    }

    public function recordDraft(): void
    {
        $this->draftSaved = true;
    }

    public function recordHandoff(): void
    {
        $this->handedOff = true;
    }

    public function savedDraft(): bool
    {
        return $this->draftSaved;
    }

    public function handedOff(): bool
    {
        return $this->handedOff;
    }
}
