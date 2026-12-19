<?php

use App\Actions\MoveVisit;
use App\Actions\ProposeDates;
use App\Actions\WithdrawProposal;
use App\Enums\NotificationCode;
use App\Enums\RescheduleReason;
use App\Models\User;
use App\Notifications\VisitNotice;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\Support\ProposalScene;

// Stored notices and `GET /notifications` (#17, design sections 5, 7 and 8). "Now" is Thursday,
// December 17, 2026 at 12:00 in Mexico City. Morgan's visit with Dana is on Thursday, December
// 24, window to the 25th.

beforeEach(function () {
    config(['patchwell.flags.pro_move' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->notice = fn (string $title, ?User $to = null) => ($to ?? $this->scene->customer)
        ->notify(new VisitNotice(NotificationCode::MovedByPro, $title, 'Body.', $this->scene->visit->id));
    $this->key = fn () => ['Idempotency-Key' => (string) Str::uuid()];
});

it('lists the user\'s own notices, newest first', function () {
    ($this->notice)('First');
    $this->travelTo('2026-12-17 19:00:00');
    ($this->notice)('Not Morgan\'s', $this->scene->pro);
    $this->travelTo('2026-12-17 20:00:00');
    ($this->notice)('Second');
    Sanctum::actingAs($this->scene->customer);

    $response = $this->getJson('/api/v1/notifications')->assertOk()->assertJsonPath('meta', ['next_cursor' => null]);

    expect(array_column($response->json('data'), 'title'))->toBe(['Second', 'First'])
        ->and($response->json('data.0'))->toBe([
            'id' => DB::table('notifications')->where('data', 'like', '%Second%')->value('id'),
            'code' => 'moved_by_pro',
            'title' => 'Second',
            'body' => 'Body.',
            'visit_id' => $this->scene->visit->id,
            'created_at' => '2026-12-17T20:00:00Z',
        ]);
});

it('keeps newest first among notices made in the same second', function () {
    // A worker that drains a queue writes many notices in one second; the order they were made in
    // must survive, through the id.
    $titles = array_map(fn (int $n) => "Notice {$n}", range(1, 10));
    foreach ($titles as $title) {
        ($this->notice)($title);
    }
    Sanctum::actingAs($this->scene->customer);

    expect(array_column($this->getJson('/api/v1/notifications')->assertOk()->json('data'), 'title'))
        ->toBe(array_reverse($titles));
});

it('pages with a cursor, the same size as every list', function () {
    config(['patchwell.page_size' => 2]);
    foreach (['One', 'Two', 'Three'] as $hour => $title) {
        $this->travelTo("2026-12-17 1{$hour}:00:00");
        ($this->notice)($title);
    }
    // Two in the same second: the id keeps them apart, and each is listed once.
    ($this->notice)('Four');
    Sanctum::actingAs($this->scene->customer);

    $titles = [];
    $url = '/api/v1/notifications';
    while ($url !== null) {
        $response = $this->getJson($url)->assertOk();
        $titles[] = array_column($response->json('data'), 'title');
        $cursor = $response->json('meta.next_cursor');
        $url = $cursor === null ? null : '/api/v1/notifications?cursor='.urlencode($cursor);
    }

    expect(array_merge(...$titles))->toHaveCount(4)->toContain('One', 'Two', 'Three', 'Four')
        ->and(array_slice(array_merge(...$titles), 2))->toBe(['Two', 'One'])
        ->and(array_map('count', $titles))->toBe([2, 2]);
});

it('answers an empty list with no notices', function () {
    Sanctum::actingAs($this->scene->pro);

    $this->getJson('/api/v1/notifications')->assertOk()->assertExactJson(['data' => [], 'meta' => ['next_cursor' => null]]);
});

it('refuses a cursor it did not make', function () {
    Sanctum::actingAs($this->scene->customer);

    $this->getJson('/api/v1/notifications?cursor=not-a-cursor')
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors('cursor');
});

it('answers 401 without a token', function () {
    $this->getJson('/api/v1/notifications')->assertUnauthorized()->assertJson(['code' => 'unauthenticated']);
});

it('counts against the reads limit', function () {
    config(['patchwell.rate_limits.reads' => 1]);
    Sanctum::actingAs($this->scene->customer);

    $this->getJson('/api/v1/notifications')->assertOk();
    $this->getJson('/api/v1/notifications')->assertTooManyRequests()->assertJson(['code' => 'rate_limited']);
});

it('writes each notice to the log too, with codes and ids only', function () {
    Log::spy();

    ($this->notice)('Dana moved your visit');

    Log::shouldHaveReceived('info')->once()->with('Notice sent', Mockery::on(fn (array $context) => $context === [
        'notice_id' => DB::table('notifications')->value('id'),
        'code' => 'moved_by_pro',
        'user_id' => $this->scene->customer->id,
        'visit_id' => $this->scene->visit->id,
    ]));
});

it('sends a notice only once the change commits, whatever the queue connection says', function () {
    // config/queue.php waits for the commit on every connection; the notice must not depend on it.
    config(['queue.connections.sync.after_commit' => false]);

    DB::transaction(function () {
        app(MoveVisit::class)->handle($this->scene->visit, $this->scene->pro, 'pd_'.$this->scene->days['2026-12-25']->id, reason: RescheduleReason::Weather);

        expect(DB::table('notifications')->count())->toBe(0);
    });

    expect(DB::table('notifications')->count())->toBe(1);
});

it('tells nobody, not even the log, when the change rolls back after the notice was sent', function (string $change) {
    // The 409s, and a failure while writing analytics, come before `notify()`, so they cannot show
    // this. Here the change is done and the notice sent, then the transaction around it fails, as a
    // failure while the Idempotency middleware saves the answer would. Set before anything queues:
    // the queue keeps the connection it resolved first.
    config(['queue.connections.sync.after_commit' => false]);
    // An open proposal for the withdraw; the move and the offer close it first, inside the rollback.
    $proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    DB::table('notifications')->delete(); // the offer's own notice
    $before = [$this->scene->fresh()->version, $proposal->fresh()->status->value];
    Log::spy();

    try {
        DB::transaction(function () use ($change, $proposal) {
            $scene = $this->scene;
            if ($change !== 'withdraw') {
                $proposal->update(['status' => 'withdrawn', 'closed_at' => now()]); // nothing open, so the move and the offer are allowed
            }
            match ($change) {
                'move' => app(MoveVisit::class)->handle($scene->fresh(), $scene->pro, 'pd_'.$scene->days['2026-12-25']->id, reason: RescheduleReason::Weather),
                'propose' => app(ProposeDates::class)->handle($scene->fresh(), $scene->pro, [$scene->days['2026-12-27']->id], RescheduleReason::Weather, null),
                'withdraw' => app(WithdrawProposal::class)->handle($proposal, $scene->pro),
            };

            // Not a RuntimeException: Mockery's own failures are, and must not be swallowed here.
            throw new DomainException('saving the answer failed');
        });
    } catch (DomainException) {
    }

    expect(DB::table('notifications')->count())->toBe(0)
        ->and([$this->scene->fresh()->version, $proposal->fresh()->status->value])->toBe($before);
    Log::shouldNotHaveReceived('info', ['Notice sent', Mockery::any()]);
})->with(['move', 'propose', 'withdraw']);

it('tells the pro which date the customer picked (row 6)', function () {
    $proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    Sanctum::actingAs($this->scene->customer);
    $this->postJson("/api/v1/proposals/{$proposal->id}/accept", ['option_id' => ProposalScene::option($proposal, '2026-12-26')], ($this->key)())
        ->assertOk();

    Sanctum::actingAs($this->scene->pro);
    $this->getJson('/api/v1/notifications')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.code', 'customer_picked')
        ->assertJsonPath('data.0.title', 'Morgan picked Saturday, December 26')
        ->assertJsonPath('data.0.body', 'Thursday, December 24 is off your list.')
        ->assertJsonPath('data.0.visit_id', $this->scene->visit->id);

    // The customer made the change, so the customer is told nothing more than the dates were offered.
    Sanctum::actingAs($this->scene->customer);
    $this->getJson('/api/v1/notifications')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.code', 'dates_offered');
});

it('tells the released pro the customer chose another pro, though the visit is no longer theirs (row 7)', function () {
    $proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    Sanctum::actingAs($this->scene->customer);
    $this->postJson("/api/v1/proposals/{$proposal->id}/decline", [], ($this->key)())->assertOk();

    Sanctum::actingAs($this->scene->pro);
    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertNotFound()->assertJson(['code' => 'not_found']);
    $this->getJson('/api/v1/notifications')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.code', 'customer_declined')
        ->assertJsonPath('data.0.title', 'Morgan chose another pro')
        ->assertJsonPath('data.0.body', 'Thursday, December 24’s visit left your list, and the day is free again.')
        ->assertJsonPath('data.0.visit_id', $this->scene->visit->id);
});
