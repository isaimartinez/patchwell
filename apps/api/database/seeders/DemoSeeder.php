<?php

namespace Database\Seeders;

use App\Actions\ProposeDates;
use App\Enums\RescheduleReason;
use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Features\SchedulingAssistant;
use App\Models\ProDay;
use App\Models\Property;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use Laravel\Pennant\Feature;

/**
 * The demo: Morgan (customer), Dana and Kai (pros), and Morgan's visits with Dana in rows 1, 2,
 * 5, 12 and 13 of docs/system-design.md, section 4. Dates are counted from today in the property's
 * zone, so the rows hold whatever day the demo runs. Kai has no visits. Morgan has the scheduling
 * assistant, which still needs its switch, PATCHWELL_SCHEDULING_ASSISTANT, turned on.
 */
class DemoSeeder extends Seeder
{
    private const ZONE = 'America/Mexico_City';

    public function run(): void
    {
        $morgan = $this->person('Morgan', 'morgan@patchwell.test', Role::Customer);
        $dana = $this->person('Dana', 'dana@patchwell.test', Role::Pro);
        $kai = $this->person('Kai', 'kai@patchwell.test', Role::Pro);

        Feature::for($morgan)->activate(SchedulingAssistant::class);

        $home = Property::query()->create(['customer_id' => $morgan->id, 'timezone' => self::ZONE]);
        $today = CarbonImmutable::now(self::ZONE)->startOfDay();

        $visit = fn (int $day, int $windowDays = 1, VisitStatus $status = VisitStatus::Scheduled) => Visit::query()->create([
            'customer_id' => $morgan->id,
            'pro_id' => $dana->id,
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
        $answer = $visit(5);                                  // Row 5, once Dana offers dates below

        // Both pros work the next 14 days, with room for three. Dana's booked days count her
        // scheduled visits.
        foreach ([$dana, $kai] as $pro) {
            foreach (range(1, 14) as $day) {
                $date = $today->addDays($day)->toDateString();
                ProDay::query()->create([
                    'pro_id' => $pro->id,
                    'date' => $date,
                    'capacity' => 3,
                    // Dana's day in nine days is full with other customers' visits, which are not
                    // seeded, so the list of days to move to visibly skips it.
                    'booked' => $pro->is($dana) && $day === 9 ? 3 : Visit::query()->where('pro_id', $pro->id)
                        ->where('scheduled_date', $date)->where('status', VisitStatus::Scheduled)->count(),
                ]);
            }
        }

        // Row 5: Dana cannot make it and offers two days, held for Morgan. Made by the same Action
        // that #17 puts behind an endpoint.
        app(ProposeDates::class)->handle(
            $answer,
            $dana,
            ProDay::query()->where('pro_id', $dana->id)
                ->whereIn('date', [$today->addDays(7)->toDateString(), $today->addDays(8)->toDateString()])
                ->pluck('id')->all(),
            RescheduleReason::Equipment,
            'My mower is in the shop for a few days.',
        );
    }

    private function person(string $name, string $email, Role $role): User
    {
        // Nobody signs in with a password in the demo.
        return User::query()->create([
            'name' => $name,
            'email' => $email,
            'password' => Str::password(32),
            'role' => $role,
            'brand' => 'patchwell',
        ]);
    }
}
