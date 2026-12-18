<?php

namespace Database\Seeders;

use App\Actions\ProposeDates;
use App\Enums\ProposalStatus;
use App\Enums\RescheduleReason;
use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Features\SchedulingAssistant;
use App\Models\ProDay;
use App\Models\Property;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use App\Visits\Deadline;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use Laravel\Pennant\Feature;

/**
 * The demo, once per brand (#14). Patchwell: Morgan (customer), Dana and Kai (pros). Quillmoor, the
 * fictional second brand: Rowan (customer), Avery and Jules (pros). Each customer has visits with
 * their brand's first pro in rows 1, 2, 5, 11, 12 and 13 of docs/system-design.md, section 4. Dates are
 * counted from today in the property's zone, so the rows hold whatever day the demo runs. The
 * second pro has no visits. A visit only ever pairs people of one brand.
 * Morgan has the scheduling assistant, which still needs its switch, PATCHWELL_SCHEDULING_ASSISTANT,
 * turned on.
 */
class DemoSeeder extends Seeder
{
    private const ZONE = 'America/Mexico_City';

    public function run(): void
    {
        $this->brand('patchwell', ['Morgan', 'Dana', 'Kai']);
        $this->brand('quillmoor', ['Rowan', 'Avery', 'Jules']);
    }

    /** @param  array{string, string, string}  $names  the customer, the pro with visits, the other pro */
    private function brand(string $brand, array $names): void
    {
        [$customer, $pro, $spare] = [
            $this->person($names[0], $brand, Role::Customer),
            $this->person($names[1], $brand, Role::Pro),
            $this->person($names[2], $brand, Role::Pro),
        ];

        // The assistant is on for Patchwell's customer only, until its evals pass (#16).
        if ($brand === 'patchwell') {
            Feature::for($customer)->activate(SchedulingAssistant::class);
        }

        $home = Property::query()->create(['customer_id' => $customer->id, 'timezone' => self::ZONE]);
        $today = CarbonImmutable::now(self::ZONE)->startOfDay();

        $visit = fn (int $day, int $windowDays = 1, VisitStatus $status = VisitStatus::Scheduled) => Visit::query()->create([
            'customer_id' => $customer->id,
            'pro_id' => $pro->id,
            'brand' => $brand, // the seeder runs without model events, which would copy it
            'property_id' => $home->id,
            'status' => $status,
            'service' => 'Lawn mowing',
            'original_date' => $today->addDays($day)->toDateString(),
            'scheduled_date' => $today->addDays($day)->toDateString(),
            'window_start' => $today->addDays($day)->toDateString(),
            'window_end' => $today->addDays($day + $windowDays - 1)->toDateString(),
            'completed_at' => $status === VisitStatus::Completed ? $today->addDays($day)->setTime(14, 0)->utc() : null,
        ]);

        $visit(6, windowDays: 2);                             // Row 1: scheduled, a window of two days
        $visit(1);                                            // Row 2: less than 48 hours left
        $visit(-3);                                           // Row 12: the date passed, still scheduled
        $visit(-10, status: VisitStatus::Completed);          // Row 13
        $visit(-6, status: VisitStatus::Cancelled);           // Row 13
        $answer = $visit(5);                                  // Row 5, once the pro offers dates below
        $usedUp = $visit(10, windowDays: 3);                  // Row 11, once the pro's two proposals are written below

        // Both pros work the next 14 days, with room for three. Booked days count the scheduled visits.
        foreach ([$pro, $spare] as $worker) {
            foreach (range(1, 14) as $day) {
                $date = $today->addDays($day)->toDateString();
                ProDay::query()->create([
                    'pro_id' => $worker->id,
                    'date' => $date,
                    'capacity' => 3,
                    // The visits' pro's day in nine days is full with other customers' visits, which
                    // are not seeded, so the list of days to move to visibly skips it.
                    'booked' => $worker->is($pro) && $day === 9 ? 3 : Visit::query()->where('pro_id', $worker->id)
                        ->where('scheduled_date', $date)->where('status', VisitStatus::Scheduled)->count(),
                ]);
            }
        }

        // Row 5: the pro cannot make it and offers two days, held for the customer. Made by the
        // Action behind `POST /visits/{visit}/proposals`, which also tells the customer (#17).
        app(ProposeDates::class)->handle(
            $answer,
            $pro,
            ProDay::query()->where('pro_id', $pro->id)
                ->whereIn('date', [$today->addDays(7)->toDateString(), $today->addDays(8)->toDateString()])
                ->pluck('id')->all(),
            RescheduleReason::Equipment,
            'My mower is in the shop for a few days.',
        );

        $this->usedBothProposals($usedUp, $pro);
    }

    /**
     * Row 11: two days ago and yesterday the pro offered dates outside the window and withdrew
     * them, so only a move inside the window is left. Written with the models, not with
     * ProposeDates and WithdrawProposal: those stamp every row with "now", and these two belong to
     * the past days the demo describes. Each offer held its days and each
     * withdraw gave them back, so the counters stay as the loop above set them. Each opening and
     * each withdraw changed the visit, so its version is 5, and the first offer marked the pro's
     * first attempt.
     */
    private function usedBothProposals(Visit $visit, User $pro): void
    {
        $now = CarbonImmutable::now();
        $offered = fn (int $day) => ProDay::query()->where('pro_id', $pro->id)
            ->where('date', $visit->scheduled_date->addDays($day)->toDateString())->sole();

        foreach ([
            [$now->subDays(2), 2, RescheduleReason::Weather, [$offered(3), $offered(4)]],
            [$now->subDay(), 1, RescheduleReason::RunningBehind, [$offered(4)]],
        ] as [$at, $openHours, $reason, $days]) {
            $proposal = (new RescheduleProposal)->forceFill([
                'visit_id' => $visit->id,
                'pro_id' => $pro->id,
                'missed_date' => $visit->scheduled_date->toDateString(),
                'reason' => $reason,
                'status' => ProposalStatus::Withdrawn,
                'expires_at' => Deadline::for($at, $visit->scheduled_date, $days[0]->date, self::ZONE),
                'closed_at' => $at->addHours($openHours),
                'created_at' => $at,
            ]);
            $proposal->save();
            foreach ($days as $day) {
                ProposalOption::query()->create(['proposal_id' => $proposal->id, 'pro_day_id' => $day->id]);
            }
        }

        Visit::query()->whereKey($visit->id)->update(['version' => 5, 'pro_tried_at' => $now->subDays(2)]);
    }

    private function person(string $name, string $brand, Role $role): User
    {
        // Nobody signs in with a password in the demo.
        return User::query()->create([
            'name' => $name,
            'email' => strtolower($name).'@'.$brand.'.test',
            'password' => Str::password(32),
            'role' => $role,
            'brand' => $brand,
        ]);
    }
}
