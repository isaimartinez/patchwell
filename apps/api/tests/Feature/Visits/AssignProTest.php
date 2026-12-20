<?php

use App\Actions\AssignPro as AssignProAction;
use App\Actions\DeclineProposal;
use App\Actions\ExpireProposal;
use App\Models\ProDay;
use App\Models\User;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Support\Facades\DB;
use Laravel\Pennant\Feature;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// Row 10 of docs/system-design.md, section 4, and "Another pro takes the visit" in section 7
// (#18). Dana offered other dates for Thursday, December 24 and Morgan did not answer by Friday,
// December 18 at 12:00 in Mexico City (18:00 UTC), so the visit needs a pro with its date kept.
// "Now" is that deadline. Kai, another Patchwell pro, works on the 24th with one visit booked.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    $this->travelTo('2026-12-18 18:00:00');
    app(ExpireProposal::class)->handle($this->proposal);
    DB::table('notifications')->delete(); // the offer's and the expiry's own notices
    // The command refuses while the switch is off; phpunit.xml pins it off.
    config(['patchwell.flags.proposal_expiry' => true]);

    $this->kai = User::factory()->pro()->create(['name' => 'Kai Moreno', 'email' => 'kai@patchwell.test']);
    $this->kaiDay = ProDay::factory()->create(['pro_id' => $this->kai->id, 'date' => '2026-12-24', 'capacity' => 3, 'booked' => 1]);
    $this->assign = fn (?string $pro = 'kai@patchwell.test', ?string $visit = null) => $this->artisan(
        'patchwell:assign-pro',
        ['visit' => $visit ?? $this->scene->visit->id, ...($pro === null ? [] : ['--pro' => $pro])],
    );
});

function nothingAssigned(ProposalScene $scene, ProDay $day, int $booked = 1): void
{
    $visit = $scene->fresh();
    expect($visit->status->value)->toBe('needs_pro')
        ->and($visit->pro_id)->toBeNull()
        ->and($visit->scheduled_date->toDateString())->toBe('2026-12-24')
        ->and($visit->version)->toBe(3)
        ->and($day->fresh()->booked)->toBe($booked)
        ->and(DB::table('analytics_events')->where('name', 'Visit Assigned')->count())->toBe(0)
        ->and(DB::table('notifications')->count())->toBe(0);
}

it('gives the visit to the spare pro on the same date, with a place on the new pro\'s day', function () {
    ($this->assign)()
        ->expectsOutput('Kai Moreno took the visit on Thursday, December 24.')
        ->assertSuccessful();

    $visit = $this->scene->fresh();
    expect($visit->status->value)->toBe('scheduled')
        ->and($visit->pro_id)->toBe($this->kai->id)
        ->and($visit->scheduled_date->toDateString())->toBe('2026-12-24')
        ->and($visit->original_date->toDateString())->toBe('2026-12-24')
        ->and($visit->window_end->toDateString())->toBe('2026-12-25')
        ->and($visit->version)->toBe(4)
        ->and($this->kaiDay->fresh()->booked)->toBe(2)
        // Dana's days stay as the expiry left them.
        ->and($this->scene->booked())->toBe([]);
});

it('writes Visit Assigned for the pro who took the visit', function () {
    ($this->assign)()->assertSuccessful();

    $event = DB::table('analytics_events')->where('name', 'Visit Assigned')->sole();
    expect($event->user_id)->toBe($this->kai->id)
        ->and($event->brand)->toBe('patchwell')
        ->and(json_decode($event->properties, true))->toBe(['visit_id' => $this->scene->visit->id, 'original_date' => '2026-12-24']);
});

it('tells the customer the new pro took the visit, only while the expiry switch is on', function (bool $on) {
    if ($on) {
        ($this->assign)()->assertSuccessful();
    } else {
        // The command refuses with the switch off, so the Action's own guard is reached directly.
        config(['patchwell.flags.proposal_expiry' => false]);
        app(AssignProAction::class)->handle($this->scene->visit, $this->kai);
    }

    $notices = DB::table('notifications')->get()->map(fn ($row) => [
        'to' => $row->notifiable_id,
        ...array_intersect_key(json_decode($row->data, true), array_flip(['code', 'title', 'body', 'visit_id'])),
    ])->all();
    expect($notices)->toBe($on ? [[
        'to' => $this->scene->customer->id,
        'code' => 'pro_assigned',
        'title' => 'Kai took your visit',
        'body' => 'Thursday, December 24 stays the same.',
        'visit_id' => $this->scene->visit->id,
    ]] : []);
})->with(['switch on' => true, 'switch off' => false]);

it('shows the customer the new pro and row 10, only while the expiry switch is on', function (bool $on) {
    ($this->assign)()->assertSuccessful();
    config(['patchwell.flags.proposal_expiry' => $on]);
    Sanctum::actingAs($this->scene->customer);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.status', 'scheduled')
        ->assertJsonPath('data.scheduled_date.date', '2026-12-24')
        ->assertJsonPath('data.pro', ['name' => 'Kai Moreno', 'first_name' => 'Kai'])
        ->assertJsonPath('data.proposal.status', 'expired')
        ->assertJsonPath('data.notice', $on ? ['code' => 'pro_assigned', 'label' => 'Kai took your visit. The date is the same.'] : null)
        ->assertJsonPath('data.allowed_actions', ['change_date', 'request_person'])
        ->assertJsonPath('data.blocked_actions', []);
})->with(['switch on' => true, 'switch off' => false]);

it('shows row 10 after the customer asked for another pro too', function () {
    config(['patchwell.flags.proposal_expiry' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $scene = ProposalScene::make(date: '2026-12-24');
    app(DeclineProposal::class)->handle($scene->propose(['2026-12-26']), $scene->customer);
    $this->travelTo('2026-12-18 18:00:00');

    ($this->assign)(visit: $scene->visit->id)->assertSuccessful();
    Sanctum::actingAs($scene->customer);

    $this->getJson("/api/v1/visits/{$scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.proposal.status', 'declined')
        ->assertJsonPath('data.notice', ['code' => 'pro_assigned', 'label' => 'Kai took your visit. The date is the same.']);
});

it('stops showing row 10 once the visit leaves the date it kept', function () {
    config(['patchwell.flags.proposal_expiry' => true]);
    ($this->assign)()->assertSuccessful();
    DB::table('visits')->where('id', $this->scene->visit->id)->update(['scheduled_date' => '2026-12-25']);
    Sanctum::actingAs($this->scene->customer);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertOk()->assertJsonPath('data.notice', null);
});

it('shows the new pro row 1: no notice and no other pro\'s proposal', function () {
    config(['patchwell.flags.proposal_expiry' => true, 'patchwell.flags.pro_move' => true]);
    Feature::flushCache();
    ($this->assign)()->assertSuccessful();
    Sanctum::actingAs($this->kai);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.status', 'scheduled')
        ->assertJsonPath('data.customer.first_name', 'Morgan')
        ->assertJsonPath('data.notice', null)
        ->assertJsonPath('data.proposal', null)
        ->assertJsonPath('data.allowed_actions', ['move_inside_window', 'propose_dates'])
        ->assertJsonPath('data.blocked_actions', []);
});

it('refuses a visit that does not need a pro, and changes nothing the second time', function () {
    ($this->assign)()->assertSuccessful();

    ($this->assign)()
        ->expectsOutput('The visit is scheduled. Only a visit that needs a pro can be given to another one.')
        ->assertExitCode(1);

    expect($this->scene->fresh()->version)->toBe(4)
        ->and($this->kaiDay->fresh()->booked)->toBe(2)
        ->and(DB::table('analytics_events')->where('name', 'Visit Assigned')->count())->toBe(1)
        ->and(DB::table('notifications')->count())->toBe(1);
});

it('refuses while the expiry switch is off, and writes nothing', function () {
    config(['patchwell.flags.proposal_expiry' => false]);

    ($this->assign)()
        ->expectsOutput('The proposal expiry switch is off (PATCHWELL_PROPOSAL_EXPIRY), so no pro is assigned: row 10 and its notice are off with it.')
        ->assertExitCode(1);

    nothingAssigned($this->scene, $this->kaiDay);
});

it('drops the released pro\'s last move, so neither side reads it as the new pro\'s', function () {
    config(['patchwell.flags.pro_move' => true]);
    Feature::flushCache();
    // Dana moved the visit inside its window before offering other dates (row 3).
    DB::table('visits')->where('id', $this->scene->visit->id)->update(['last_move' => json_encode([
        'from' => '2026-12-23', 'to' => '2026-12-24', 'by' => 'pro', 'reason' => 'equipment',
        'note' => 'The mower is in the shop.', 'inside_window' => true, 'at' => '2026-12-16T18:00:00+00:00',
    ])]);

    ($this->assign)()->assertSuccessful();

    expect($this->scene->fresh()->last_move)->toBeNull();
    foreach ([$this->kai, $this->scene->customer] as $viewer) {
        Sanctum::actingAs($viewer);
        $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertOk()->assertJsonPath('data.last_move', null);
    }
});

it('refuses a pro who cannot take the visit, and writes nothing', function (string $case, string $pro, string $message) {
    $booked = 1;
    match ($case) {
        'other brand' => ProDay::factory()->create([
            'pro_id' => User::factory()->pro()->create(['name' => 'Jules Park', 'email' => 'jules@quillmoor.test', 'brand' => 'quillmoor'])->id,
            'date' => '2026-12-24',
        ]),
        'customer' => User::factory()->create(['name' => 'Riley Stone', 'email' => 'riley@patchwell.test']),
        'released' => $this->scene->pro->update(['email' => 'dana@patchwell.test']),
        'no day' => $this->kaiDay->update(['date' => '2026-12-23']),
        'no room' => $this->kaiDay->update(['booked' => $booked = 3]),
    };

    ($this->assign)($pro)->expectsOutput($message)->assertExitCode(1);

    nothingAssigned($this->scene, $this->kaiDay, $booked);
})->with([
    'a pro of another brand' => ['other brand', 'jules@quillmoor.test', 'Jules Park is a pro of quillmoor, and the visit is patchwell’s.'],
    'a customer' => ['customer', 'riley@patchwell.test', 'Riley Stone is not a pro.'],
    'the pro who was released' => ['released', 'dana@patchwell.test', 'Dana Fields was released from this visit. Pick another pro.'],
    'a pro with no day on the date' => ['no day', 'kai@patchwell.test', 'Kai Moreno does not work on Thursday, December 24.'],
    'a pro with no room on the date' => ['no room', 'kai@patchwell.test', 'Kai Moreno has no room on Thursday, December 24.'],
]);

it('refuses a date that has passed in the property\'s zone', function () {
    // 06:00 UTC on the 25th is midnight in Mexico City.
    $this->travelTo('2026-12-25 06:00:00');

    ($this->assign)()->expectsOutput('Thursday, December 24 has passed.')->assertExitCode(1);

    nothingAssigned($this->scene, $this->kaiDay);
});

it('still assigns on the visit\'s own day, until midnight in the property\'s zone', function () {
    $this->travelTo('2026-12-25 05:59:59');

    ($this->assign)()->assertSuccessful();

    expect($this->scene->fresh()->pro_id)->toBe($this->kai->id);
});

it('refuses an unknown visit or email', function (?string $visit, string $pro, string $message) {
    ($this->assign)($pro, $visit)->expectsOutput($message)->assertExitCode(1);

    nothingAssigned($this->scene, $this->kaiDay);
})->with([
    'visit' => ['01kcq3v9m2r8nothere00000000', 'kai@patchwell.test', 'No visit has the id 01kcq3v9m2r8nothere00000000.'],
    'email' => [null, 'nobody@patchwell.test', 'No user has the email nobody@patchwell.test.'],
]);

it('writes nothing when the visit changes between its read and its update', function () {
    // Another change bumps the version right after the new pro's day is taken, inside the same
    // transaction, so the conditional update on the visit finds no row.
    $bumped = false;
    DB::listen(function (QueryExecuted $query) use (&$bumped) {
        if (! $bumped && str_starts_with($query->sql, 'update "pro_days"')) {
            $bumped = true;
            DB::table('visits')->where('id', $this->scene->visit->id)->increment('version');
        }
    });

    ($this->assign)()->expectsOutput('The visit changed during the assignment. Nothing was changed.')->assertExitCode(1);

    expect($bumped)->toBeTrue();
    nothingAssigned($this->scene, $this->kaiDay);
});

it('picks the brand\'s first pro with room, other than the released one, without --pro', function () {
    // Dana, the released pro, has room, and so does a pro of another brand made before the others.
    $other = User::factory()->pro()->create(['brand' => 'quillmoor']);
    ProDay::factory()->create(['pro_id' => $other->id, 'date' => '2026-12-24']);
    $this->kaiDay->update(['booked' => 3]);
    $lee = User::factory()->pro()->create(['name' => 'Lee Hart']);
    ProDay::factory()->create(['pro_id' => $lee->id, 'date' => '2026-12-24']);
    $sam = User::factory()->pro()->create(['name' => 'Sam Ito']);
    ProDay::factory()->create(['pro_id' => $sam->id, 'date' => '2026-12-24']);

    ($this->assign)(null)->expectsOutput('Lee Hart took the visit on Thursday, December 24.')->assertSuccessful();

    expect($this->scene->fresh()->pro_id)->toBe($lee->id);
});

it('refuses without --pro when no other pro of the brand has room', function () {
    $this->kaiDay->update(['booked' => 3]);

    ($this->assign)(null)
        ->expectsOutput('No other pro of patchwell has room on Thursday, December 24.')
        ->assertExitCode(1);

    nothingAssigned($this->scene, $this->kaiDay, 3);
});
