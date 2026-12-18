<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Enums\ProposalStatus;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Visits\DateLabels;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A visit's latest proposal, with every label written by the server (design, section 7, "The
 * proposal in a visit"). Each side reads it in its own words: the customer is asked to answer, the
 * visit's pro is told the dates were sent and can withdraw them (#17). Needs `visit` (with
 * `property` and `customer`), `pro` and `options.proDay` loaded.
 *
 * @mixin RescheduleProposal
 */
final class ProposalResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $visit = $this->visit;
        $zone = $visit->property->timezone;
        $day = DateLabels::day($this->missed_date);
        $expires = $this->expires_at->setTimezone($zone);
        $by = DateLabels::day($expires).', '.DateLabels::time($expires);
        $viewer = $request->user();

        // The visit's pro reads the same keys in the pro's words, and can withdraw while the
        // proposal waits (#17, row 5). A closed one is history: no "still yours", nothing to withdraw.
        $labels = $viewer instanceof User && $visit->isPro($viewer)
            ? $this->forPro($day, $visit->customer->firstName(), $by, $this->status === ProposalStatus::Pending)
            : $this->forCustomer($day, $this->pro->firstName(), $by);

        return [
            'id' => $this->id,
            'status' => $this->status->value,
            'title' => $labels['title'],
            'reason' => ['code' => $this->reason->value, 'label' => $this->reason->label()],
            'note' => $this->note,
            'expires_at' => $this->expires_at->toIso8601ZuluString(),
            'expires_label' => $labels['expires_label'],
            'no_answer_label' => $labels['no_answer_label'],
            'decline_label' => $labels['decline_label'],
            'withdraw_label' => $labels['withdraw_label'],
            'options' => $this->options
                ->sortBy(fn (ProposalOption $option) => $option->proDay->date->toDateString())
                ->values()
                ->map(fn (ProposalOption $option) => [
                    'id' => $option->publicId(),
                    'date' => $option->proDay->date->toDateString(),
                    'label' => DateLabels::day($option->proDay->date),
                    'parts' => DateLabels::parts($option->proDay->date),
                ])
                ->all(),
        ];
    }

    /** @return array{title: string, expires_label: string, no_answer_label: string, decline_label: string, withdraw_label: null} */
    private function forCustomer(string $day, string $pro, string $by): array
    {
        return [
            'title' => "{$pro} can’t make {$day}",
            'expires_label' => "Answer by {$by}.",
            'no_answer_label' => "With no answer, {$day} stays booked and we look for another pro.",
            'decline_label' => "{$day} stays booked. {$pro} leaves this visit and we look for someone else. We can’t be sure we’ll find one for that day.",
            'withdraw_label' => null,
        ];
    }

    /** @return array{title: string, expires_label: string, no_answer_label: string, decline_label: string, withdraw_label: string|null} */
    private function forPro(string $day, string $customer, string $by, bool $open): array
    {
        return [
            'title' => $open ? "Dates sent. {$day} is still yours." : "You offered other days for {$day}",
            'expires_label' => "{$customer} has until {$by}.",
            'no_answer_label' => 'With no answer, this visit goes to another pro.',
            'decline_label' => "If {$customer} asks for another pro, this visit leaves your list.",
            'withdraw_label' => $open ? "I can make {$day} after all" : null,
        ];
    }
}
