<?php

use App\Actions\ExpireProposal;
use App\Analytics\Analytics;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// Row 8 of docs/system-design.md, section 4, and "The customer does not answer" in section 8.
// "Now" is Thursday, December 17, 2026 at 12:00 in Mexico City. Dana cannot make Thursday,
// December 24 and offers Saturday the 26th and Monday the 28th, to answer by Friday, December 18
// at 12:00 there (18:00 UTC). Morgan does not answer.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    DB::table('notifications')->delete(); // the offer's own notice
    $this->expire = fn () => app(ExpireProposal::class)->handle($this->proposal);
});

/** @return list<array{to: string, code: string, title: string, body: string}> */
function expiryNotices(): array
{
    return DB::table('notifications')->orderBy('id')->get()->map(fn ($row) => [
        'to' => $row->notifiable_id,
        ...array_intersect_key(json_decode($row->data, true), array_flip(['code', 'title', 'body'])),
    ])->all();
}

function nothingExpired(ProposalScene $scene, string $status = 'pending'): void
{
    $visit = $scene->fresh();
    expect($visit->status->value)->toBe('scheduled')
        ->and($visit->pro_id)->toBe($scene->pro->id)
        ->and($visit->version)->toBe(2)
        ->and($scene->booked())->toBe(['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1])
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Expired')->count())->toBe(0)
        ->and(DB::table('notifications')->count())->toBe(0);
}

it('closes a late proposal as expired and leaves the visit looking for a pro on its date', function () {
    $this->travelTo('2026-12-18 18:00:00');

    $visit = ($this->expire)();

    expect($visit?->id)->toBe($this->scene->visit->id);
    $visit = $this->scene->fresh();
    $proposal = $this->proposal->fresh();
    expect($proposal->status->value)->toBe('expired')
        ->and($proposal->closed_at->toIso8601ZuluString())->toBe('2026-12-18T18:00:00Z')
        ->and($proposal->accepted_date)->toBeNull()
        ->and($visit->status->value)->toBe('needs_pro')
        ->and($visit->pro_id)->toBeNull()
        ->and($visit->scheduled_date->toDateString())->toBe('2026-12-24')
        ->and($visit->window_start->toDateString())->toBe('2026-12-24')
        ->and($visit->window_end->toDateString())->toBe('2026-12-25')
        ->and($visit->version)->toBe(3);
});

it('releases every held day and the pro\'s original day', function () {
    $this->travelTo('2026-12-18 18:00:01');

    ($this->expire)();

    expect($this->scene->booked())->toBe([]);
});

it('writes Reschedule Expired with no user and the visit\'s brand', function () {
    $scene = ProposalScene::make(brand: 'test_brand');
    $proposal = $scene->propose();
    $this->travelTo('2026-12-18 18:30:00');

    app(ExpireProposal::class)->handle($proposal);

    $event = DB::table('analytics_events')->where('name', 'Reschedule Expired')->sole();
    expect($event->user_id)->toBeNull()
        ->and($event->brand)->toBe('test_brand')
        ->and(json_decode($event->properties, true))->toBe(['visit_id' => $scene->visit->id, 'minutes_open' => 1470]);
});

it('tells the customer time ran out and the released pro there was no answer', function () {
    $this->travelTo('2026-12-18 18:00:00');

    ($this->expire)();

    expect(expiryNotices())->toEqualCanonicalizing([
        [
            'to' => $this->scene->customer->id,
            'code' => 'time_ran_out',
            'title' => 'Time to answer ran out',
            'body' => 'Thursday, December 24 stays booked. We’re looking for another pro.',
        ],
        [
            'to' => $this->scene->pro->id,
            'code' => 'no_answer',
            'title' => 'No answer from Morgan in time',
            'body' => 'Thursday, December 24’s visit left your list, and the day is free again.',
        ],
    ]);
});

it('shows the customer row 8 on the visit', function () {
    $this->travelTo('2026-12-18 18:00:00');
    ($this->expire)();
    Sanctum::actingAs($this->scene->customer);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.status', 'needs_pro')
        ->assertJsonPath('data.status_label', 'Looking for a pro')
        ->assertJsonPath('data.scheduled_date.date', '2026-12-24')
        ->assertJsonPath('data.pro', null)
        ->assertJsonPath('data.proposal.status', 'expired')
        ->assertJsonPath('data.notice', [
            'code' => 'looking_for_pro',
            'label' => 'Time to answer ran out, so we’re looking for another pro. Thursday, December 24 stays booked.',
        ])
        ->assertJsonPath('data.allowed_actions', ['request_person'])
        ->assertJsonPath('data.blocked_actions', [[
            'action' => 'change_date',
            'code' => 'looking_for_pro',
            'label' => 'We’re looking for another pro. You can change the date once one takes the visit.',
        ]]);
});

it('changes nothing before the deadline', function () {
    $this->travelTo('2026-12-18 17:59:59');

    expect(($this->expire)())->toBeNull()
        ->and($this->proposal->fresh()->status->value)->toBe('pending');
    nothingExpired($this->scene);
});

it('changes nothing once the proposal is closed', function (string $status) {
    $this->proposal->update(['status' => $status, 'closed_at' => '2026-12-17 19:00:00']);
    $this->travelTo('2026-12-18 19:00:00');

    expect(($this->expire)())->toBeNull()
        ->and($this->proposal->fresh()->status->value)->toBe($status)
        ->and($this->proposal->fresh()->closed_at->toIso8601ZuluString())->toBe('2026-12-17T19:00:00Z');
    nothingExpired($this->scene);
})->with(['accepted', 'declined', 'withdrawn', 'expired']);

it('changes nothing the second time', function () {
    $this->travelTo('2026-12-18 18:00:00');
    ($this->expire)();

    expect(($this->expire)())->toBeNull()
        ->and($this->scene->fresh()->version)->toBe(3)
        ->and($this->scene->booked())->toBe([])
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Expired')->count())->toBe(1)
        ->and(DB::table('notifications')->count())->toBe(2);
});

it('keeps everything as it was when writing the event fails', function () {
    $this->mock(Analytics::class)->shouldReceive('recordForBrand')->andThrow(new RuntimeException('analytics is down'));
    $this->travelTo('2026-12-18 18:00:00');

    expect(fn () => ($this->expire)())->toThrow(RuntimeException::class, 'analytics is down');

    expect($this->proposal->fresh()->status->value)->toBe('pending');
    nothingExpired($this->scene);
});

it('writes no event and tells nobody when the transaction around it rolls back', function () {
    // The expiry is done, its event written and its notices sent, then the transaction it is
    // nested in fails. Set before anything queues: the queue keeps the connection it resolved first.
    config(['queue.connections.sync.after_commit' => false]);
    $this->travelTo('2026-12-18 18:00:00');

    try {
        DB::transaction(function () {
            expect(($this->expire)())->not->toBeNull()
                ->and(DB::table('analytics_events')->where('name', 'Reschedule Expired')->count())->toBe(1);

            throw new DomainException('the outer change failed');
        });
    } catch (DomainException) {
    }

    expect($this->proposal->fresh()->status->value)->toBe('pending');
    nothingExpired($this->scene);
});
