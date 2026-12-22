<?php

namespace Database\Seeders;

use App\Actions\ProposeDates;
use App\Enums\ProposalStatus;
use App\Enums\RescheduleReason;
use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Features\SchedulingAssistant;
use App\Models\AnalyticsEvent;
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
 * The demo, once per brand (#14). Patchwell: Morgan (customer), Dana and Kai (pros), and Riley (a
 * second customer). Quillmoor, the fictional second brand: Rowan (customer), Avery and Jules (pros),
 * and Sasha (a second customer). Each first customer has visits with their brand's first pro in rows
 * 1, 2, 5, 11, 12 and 13 of docs/system-design.md, section 4, and one in row 7 that this pro left,
 * so it looks for another until someone runs `patchwell:assign-pro` (#71). Dates are counted from
 * today in the property's zone, so the rows hold whatever day the demo runs. The second pro has no
 * upcoming visits. The second customer's three visits fill the first pro's day in nine days, and
 * their past visits are the history the reschedule handshake's metric reads (#18). A visit only
 * ever pairs people of one brand.
 * Morgan has the scheduling assistant, which still needs its switch, PATCHWELL_SCHEDULING_ASSISTANT,
 * turned on.
 */
class DemoSeeder extends Seeder
{
    private const ZONE = 'America/Mexico_City';

    public function run(): void
    {
        $this->brand('patchwell', ['Morgan', 'Dana', 'Kai', 'Riley']);
        $this->brand('quillmoor', ['Rowan', 'Avery', 'Jules', 'Sasha']);
    }

    /** @param  array{string, string, string, string}  $names  the customer, the pro with visits, the other pro, the second customer */
    private function brand(string $brand, array $names): void
    {
        [$customer, $pro, $spare, $second] = [
            $this->person($names[0], $brand, Role::Customer),
            $this->person($names[1], $brand, Role::Pro),
            $this->person($names[2], $brand, Role::Pro),
            $this->person($names[3], $brand, Role::Customer),
        ];

        // The assistant is on for Patchwell's customer only, until its evals pass (#16).
        if ($brand === 'patchwell') {
            Feature::for($customer)->activate(SchedulingAssistant::class);
        }

        $home = Property::query()->create(['customer_id' => $customer->id, 'timezone' => self::ZONE]);
        $secondHome = Property::query()->create(['customer_id' => $second->id, 'timezone' => self::ZONE]);
        $today = CarbonImmutable::now(self::ZONE)->startOfDay();

        // At the first customer's home unless another is given; the home decides the customer.
        $visit = fn (int $day, int $windowDays = 1, VisitStatus $status = VisitStatus::Scheduled, ?Property $at = null) => Visit::query()->create([
            'customer_id' => ($at ?? $home)->customer_id,
            'pro_id' => $pro->id,
            'brand' => $brand, // the seeder runs without model events, which would copy it
            'property_id' => ($at ?? $home)->id,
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
        $unmanned = $visit(4, status: VisitStatus::NeedsPro); // Row 7, once the offer the customer declined is written below

        // The pro's day in nine days is full with the second customer's visits, so the list of days
        // to move to visibly skips it, and its counter matches real visits (#18's daily check).
        foreach (range(1, 3) as $_) {
            $visit(9, at: $secondHome);
        }

        // Both pros work the next 14 days, with room for three. Booked days count the scheduled visits.
        foreach ([$pro, $spare] as $worker) {
            foreach (range(1, 14) as $day) {
                $date = $today->addDays($day)->toDateString();
                ProDay::query()->create([
                    'pro_id' => $worker->id,
                    'date' => $date,
                    'capacity' => 3,
                    'booked' => Visit::query()->where('pro_id', $worker->id)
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
        $this->lookingForPro($unmanned, $pro);
        $this->history($secondHome, $second, $pro, $spare, $today);
    }

    /**
     * The metric's history (#18, design section 2): the second customer's past visits, each with
     * the events it wrote, backdated. Written with the models, since the Actions stamp "now" and
     * these belong to the past. Only the visits and their events: the seed publishes no past days,
     * so their proposals and held days are not rebuilt, and no pro day counts them, since each
     * ends completed or cancelled. A visit whose customer asked for another pro that nobody found
     * ends cancelled, so no past visit still looks for a pro. `docs/metrics/reschedule-handshake.sql`
     * reads these events, and tests/Race/HandshakeMetricTest.php checks its numbers.
     *
     * Each step is [what, day, hour, day]: the day and hour it happened, and the day it moved to, or
     * the first of the two days offered. Days count from today; hours are in the property's zone.
     */
    private function history(Property $home, User $customer, User $pro, User $spare, CarbonImmutable $today): void
    {
        foreach ([
            [-20, 3, [['moved', -22, 9, -19]], VisitStatus::Completed],                     // a move inside the window, in time
            [-7, 2, [['moved', -9, 9, -6]], VisitStatus::Cancelled],                        // a move, then cancelled
            [-25, 1, [['proposed', -27, 9, -18], ['accepted', -27, 12, -18]], VisitStatus::Completed], // accepted, on day 7
            [-14, 1, [['proposed', -17, 10, -13], ['expired', -16, 10, 0], ['assigned', -16, 13, 0]], VisitStatus::Completed],
            [-12, 1, [['proposed', -14, 9, -10], ['declined', -14, 11, 0]], VisitStatus::Cancelled], // never taken
            [-30, 1, [['proposed', -32, 9, -29], ['withdrawn', -32, 10, 0]], VisitStatus::Completed], // the pro kept the date
            [-19, 2, [['moved', -23, 9, -18], ['proposed', -21, 15, -17], ['accepted', -21, 16, -17]], VisitStatus::Completed],
            [-28, 1, [['proposed', -30, 9, -19], ['accepted', -30, 14, -19]], VisitStatus::Completed], // accepted, on day 9: late
            [-3, 2, [['moved', -5, 9, -2]], VisitStatus::Completed],                        // too recent for the metric
        ] as [$day, $windowDays, $steps, $status]) {
            $original = $today->addDays($day);
            $visit = Visit::query()->create([
                'customer_id' => $customer->id, 'pro_id' => $pro->id, 'brand' => $customer->brand,
                'property_id' => $home->id, 'status' => VisitStatus::Scheduled, 'service' => 'Lawn mowing',
                'original_date' => $original->toDateString(), 'scheduled_date' => $original->toDateString(),
                'window_start' => $original->toDateString(), 'window_end' => $original->addDays($windowDays - 1)->toDateString(),
            ]);
            [$date, $holder, $offeredAt, $tried, $lastMove] = [$original, $pro, $today, null, null];
            $base = ['visit_id' => $visit->id, 'original_date' => $original->toDateString()];
            $event = fn (string $name, ?User $by, CarbonImmutable $at, array $properties) => $this->event($visit, $name, $by, $at, $properties);

            foreach ($steps as [$step, $on, $hour, $to]) {
                $at = $today->addDays($on)->setTime($hour, 0)->utc();
                $target = $today->addDays($to);
                $minutes = (int) $offeredAt->diffInMinutes($at);
                if (in_array($step, ['moved', 'proposed'], true)) {
                    $tried ??= $at;
                }

                if ($step === 'moved' || $step === 'accepted') {
                    // As dates: the visit's are midnight in UTC, and these midnight in the property's zone.
                    $inside = $target->toDateString() >= $visit->window_start->toDateString()
                        && $target->toDateString() <= $visit->window_end->toDateString();
                    [$by, $reason] = $step === 'moved' ? ['pro', 'weather'] : ['customer', 'equipment'];
                    if ($step === 'accepted') {
                        $event('Reschedule Accepted', $customer, $at, [
                            'visit_id' => $visit->id, 'new_date' => $target->toDateString(), 'minutes_to_answer' => $minutes, 'via' => 'buttons',
                        ]);
                    }
                    $event('Visit Moved', $by === 'pro' ? $pro : $customer, $at, $base + [
                        'from' => $date->toDateString(), 'to' => $target->toDateString(), 'initiated_by' => $by,
                        'inside_window' => $inside, 'reason' => $reason, 'via' => 'buttons',
                    ]);
                    $lastMove = [
                        'from' => $date->toDateString(), 'to' => $target->toDateString(), 'by' => $by, 'reason' => $reason, 'note' => null,
                        'inside_window' => $inside, 'picked_offer' => $by === 'customer', 'at' => $at->toIso8601ZuluString(),
                    ];
                    $date = $target;
                } elseif ($step === 'proposed') {
                    $offeredAt = $at;
                    $startsAt = CarbonImmutable::parse($date->toDateString().' '.config()->string('patchwell.day_starts_at'), self::ZONE);
                    $event('Reschedule Proposed', $pro, $at, $base + [
                        'reason' => 'equipment', 'options_count' => 2, 'hours_to_visit' => (int) $at->diffInHours($startsAt),
                    ]);
                } elseif ($step === 'assigned') {
                    $holder = $spare;
                    $event('Visit Assigned', $spare, $at, $base);
                } else { // Declined by the customer, expired by nobody, or withdrawn by the pro.
                    $holder = $step === 'withdrawn' ? $pro : null;
                    $by = ['declined' => $customer, 'expired' => null, 'withdrawn' => $pro][$step];
                    $event('Reschedule '.ucfirst($step), $by, $at, ['visit_id' => $visit->id, 'minutes_open' => $minutes]);
                }
            }

            $doneAt = $date->setTime(14, 0)->utc();
            if ($status === VisitStatus::Completed && $holder !== null) {
                $event('Visit Completed', $holder, $doneAt, $base + ['completed_date' => $date->toDateString()]);
            }
            Visit::query()->whereKey($visit->id)->update([
                'status' => $status, 'pro_id' => $holder?->id, 'scheduled_date' => $date->toDateString(),
                // Picking an offered day makes it the whole window, as accepting does.
                ...(($lastMove['picked_offer'] ?? false) ? ['window_start' => $date->toDateString(), 'window_end' => $date->toDateString()] : []),
                'last_move' => $lastMove === null ? null : json_encode($lastMove),
                'pro_tried_at' => $tried, 'completed_at' => $status === VisitStatus::Completed ? $doneAt : null,
            ]);
        }
    }

    /**
     * A backdated event of the visit, in the visit's brand, by whoever acted: nobody for an expiry.
     *
     * @param  array<string, mixed>  $properties
     */
    private function event(Visit $visit, string $name, ?User $user, CarbonImmutable $at, array $properties): void
    {
        AnalyticsEvent::query()->create([
            'name' => $name, 'user_id' => $user?->id, 'brand' => $visit->brand,
            'properties' => $properties, 'occurred_at' => $at,
        ]);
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
        $this->closedProposal($visit, $pro, $now->subDays(2), 2, RescheduleReason::Weather, [3, 4], ProposalStatus::Withdrawn);
        $this->closedProposal($visit, $pro, $now->subDay(), 1, RescheduleReason::RunningBehind, [4], ProposalStatus::Withdrawn);

        Visit::query()->whereKey($visit->id)->update(['version' => 5, 'pro_tried_at' => $now->subDays(2)]);
    }

    /**
     * Row 7 (#71): yesterday the pro offered two dates and an hour later the customer asked for
     * another pro, so the visit keeps its date with nobody on it. Written with the models, as row 11
     * is and for the same reason: ProposeDates and DeclineProposal would also tell both sides about
     * it today. Like row 11 it writes no events, so the metric's numbers stay the history's. The
     * counters above count scheduled visits only, so this one holds no day.
     */
    private function lookingForPro(Visit $visit, User $pro): void
    {
        $at = CarbonImmutable::now()->subDay();
        $this->closedProposal($visit, $pro, $at, 1, RescheduleReason::RunningBehind, [2, 3], ProposalStatus::Declined);

        Visit::query()->whereKey($visit->id)->update(['version' => 3, 'pro_tried_at' => $at, 'pro_id' => null]);
    }

    /**
     * A past offer of the pro's days, counted from the visit's date, that no longer holds them.
     *
     * @param  non-empty-list<int>  $offered
     */
    private function closedProposal(Visit $visit, User $pro, CarbonImmutable $at, int $openHours, RescheduleReason $reason, array $offered, ProposalStatus $status): void
    {
        $dates = array_map(fn (int $day) => $visit->scheduled_date->addDays($day), $offered);
        $proposal = (new RescheduleProposal)->forceFill([
            'visit_id' => $visit->id,
            'pro_id' => $pro->id,
            'missed_date' => $visit->scheduled_date->toDateString(),
            'reason' => $reason,
            'status' => $status,
            'expires_at' => Deadline::for($at, $visit->scheduled_date, $dates[0], self::ZONE),
            'closed_at' => $at->addHours($openHours),
            'created_at' => $at,
        ]);
        $proposal->save();
        foreach ($dates as $date) {
            $day = ProDay::query()->where('pro_id', $pro->id)->where('date', $date->toDateString())->sole();
            ProposalOption::query()->create(['proposal_id' => $proposal->id, 'pro_day_id' => $day->id]);
        }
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
