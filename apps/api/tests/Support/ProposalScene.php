<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Actions\ProposeDates;
use App\Enums\ProposalStatus;
use App\Enums\RescheduleReason;
use App\Models\ProDay;
use App\Models\Property;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;

/**
 * Morgan Hale's visit with Dana Fields at a property in Mexico City (or the zone given), and Dana's days around it
 * with room for three visits each. The visit's own day counts the visit. Proposals are made by
 * the same Action that #17 puts behind an endpoint.
 */
final class ProposalScene
{
    /** @param  array<string, ProDay>  $days  by date */
    private function __construct(
        public Visit $visit,
        public readonly User $customer,
        public readonly User $pro,
        public readonly array $days,
    ) {}

    public static function make(string $date = '2026-12-24', string $windowEnd = '2026-12-25', string $brand = 'patchwell', string $timezone = 'America/Mexico_City'): self
    {
        $customer = User::factory()->create(['name' => 'Morgan Hale', 'brand' => $brand]);
        $pro = User::factory()->pro()->create(['name' => 'Dana Fields', 'brand' => $brand]);
        $property = Property::factory()->for($customer, 'customer')->create(['timezone' => $timezone]);
        $visit = Visit::factory()->for($customer, 'customer')->for($pro, 'pro')->for($property)
            ->on($date)->create(['window_end' => $windowEnd]);

        $days = [];
        $first = CarbonImmutable::parse($date)->subDays(7);
        foreach (range(0, 22) as $offset) {
            $day = $first->addDays($offset)->toDateString();
            $days[$day] = ProDay::factory()->create([
                'pro_id' => $pro->id,
                'date' => $day,
                'capacity' => 3,
                'booked' => $day === $date ? 1 : 0,
            ]);
        }

        return new self($visit, $customer, $pro, $days);
    }

    /** @param  list<string>  $dates */
    public function propose(
        array $dates = ['2026-12-26', '2026-12-28'],
        RescheduleReason $reason = RescheduleReason::Equipment,
        ?string $note = 'Mower is in the shop until Saturday.',
    ): RescheduleProposal {
        $proposal = app(ProposeDates::class)->handle(
            $this->fresh(),
            $this->pro,
            array_map(fn (string $date) => $this->days[$date]->id, $dates),
            $reason,
            $note,
        );
        $this->visit = $this->fresh();

        return $proposal;
    }

    /**
     * Two proposals Dana made on the visit and withdrew before "now", so she used her two (row 11).
     * They hold no day.
     */
    public function twoWithdrawn(): void
    {
        foreach (['2026-12-15 18:00:00', '2026-12-16 18:00:00'] as $at) {
            RescheduleProposal::query()->create([
                'visit_id' => $this->visit->id,
                'pro_id' => $this->pro->id,
                'missed_date' => $this->visit->scheduled_date->toDateString(),
                'reason' => RescheduleReason::Equipment,
                'status' => ProposalStatus::Withdrawn,
                'expires_at' => $at,
                'closed_at' => $at,
            ]);
        }
    }

    public function fresh(): Visit
    {
        return $this->visit->fresh(['property', 'customer', 'pro']) ?? $this->visit;
    }

    /** @return array<string, int> booked places on each of Dana's days that has any */
    public function booked(): array
    {
        return ProDay::query()->where('pro_id', $this->pro->id)->where('booked', '>', 0)->orderBy('date')
            ->get()->mapWithKeys(fn (ProDay $day) => [$day->date->toDateString() => $day->booked])->all();
    }

    /** The `po_` id of the option offered on this date. */
    public static function option(RescheduleProposal $proposal, string $date): string
    {
        return $proposal->options()->with('proDay')->get()
            ->firstOrFail(fn ($option) => $option->proDay->date->toDateString() === $date)
            ->publicId();
    }
}
