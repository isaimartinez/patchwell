<?php

use App\Actions\ExpireProposal;
use App\Http\Middleware\ExpireLateProposal;
use App\Http\Middleware\Idempotency;
use App\Models\User;
use App\Models\Visit;
use Illuminate\Auth\Middleware\Authorize;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Routing\Route;
use Illuminate\Routing\Router;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;

// A late proposal never looks open (#18, design section 6, "Two people acting at once", and
// section 7, "Expiry"). The scheduler never runs here: the request itself expires the proposal
// first, and commits that before the policy and the idempotency check. "Now" is Thursday,
// December 17, 2026 at 12:00 in Mexico City. Dana offers other dates for Thursday, December 24,
// to answer by Friday, December 18 at 12:00 there (18:00 UTC). Morgan does not answer.

beforeEach(function () {
    config(['patchwell.flags.proposal_expiry' => true, 'patchwell.flags.pro_move' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->proposal = $this->scene->propose(['2026-12-26', '2026-12-28']);
    DB::table('notifications')->delete(); // the offer's own notice
    $this->key = fn () => ['Idempotency-Key' => (string) Str::uuid()];
    $this->travelTo('2026-12-18 18:00:01');
});

function expiredOnRequest(ProposalScene $scene): void
{
    $visit = $scene->fresh();
    expect($visit->status->value)->toBe('needs_pro')
        ->and($visit->pro_id)->toBeNull()
        ->and($visit->version)->toBe(3)
        ->and($scene->booked())->toBe([])
        ->and(DB::table('reschedule_proposals')->value('status'))->toBe('expired')
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Expired')->count())->toBe(1);
}

function stillLate(ProposalScene $scene): void
{
    $visit = $scene->fresh();
    expect($visit->status->value)->toBe('scheduled')
        ->and($visit->pro_id)->toBe($scene->pro->id)
        ->and($visit->version)->toBe(2)
        ->and($scene->booked())->toBe(['2026-12-24' => 1, '2026-12-26' => 1, '2026-12-28' => 1])
        ->and(DB::table('reschedule_proposals')->value('status'))->toBe('pending')
        ->and(DB::table('analytics_events')->where('name', 'Reschedule Expired')->count())->toBe(0)
        ->and(DB::table('notifications')->count())->toBe(0);
}

it('shows the customer row 8 and the expired proposal on the first read after the deadline', function () {
    Sanctum::actingAs($this->scene->customer);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.status', 'needs_pro')
        ->assertJsonPath('data.pro', null)
        ->assertJsonPath('data.scheduled_date.date', '2026-12-24')
        ->assertJsonPath('data.proposal.status', 'expired')
        ->assertJsonPath('data.notice.code', 'looking_for_pro')
        ->assertJsonPath('data.notice.label', 'Time to answer ran out, so we’re looking for another pro. Thursday, December 24 stays booked.');

    expiredOnRequest($this->scene);
});

it('shows row 8 in the customer\'s list', function () {
    Sanctum::actingAs($this->scene->customer);

    $this->getJson('/api/v1/visits')
        ->assertOk()
        ->assertJsonPath('data.0.status', 'needs_pro')
        ->assertJsonPath('data.0.notice.code', 'looking_for_pro');

    expiredOnRequest($this->scene);
});

it('answers the released pro 404 on the first read after the deadline', function () {
    Sanctum::actingAs($this->scene->pro);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertNotFound()->assertJson(['code' => 'not_found']);

    expiredOnRequest($this->scene);
});

it('runs before the policy, so the released pro gets 404 from a route that authorizes first', function (string $method, string $uri) {
    Sanctum::actingAs($this->scene->pro);
    $uri = strtr($uri, ['{visit}' => $this->scene->visit->id, '{proposal}' => $this->proposal->id]);

    $this->json($method, "/api/v1{$uri}", [], ($this->key)())->assertNotFound()->assertJson(['code' => 'not_found']);

    expiredOnRequest($this->scene);
    expect(DB::table('idempotency_keys')->count())->toBe(0);
})->with([
    'move options' => ['GET', '/visits/{visit}/move-options'],
    'withdraw' => ['POST', '/proposals/{proposal}/withdraw'],
    'offer dates' => ['POST', '/visits/{visit}/proposals'],
]);

it('takes the visit off the released pro\'s list', function () {
    Sanctum::actingAs($this->scene->pro);

    $this->getJson('/api/v1/visits')->assertOk()->assertJsonPath('data', []);

    expiredOnRequest($this->scene);
});

it('tells the released pro there was no answer', function () {
    Sanctum::actingAs($this->scene->pro);
    $this->getJson('/api/v1/visits')->assertOk();

    $this->getJson('/api/v1/notifications')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.code', 'no_answer')
        ->assertJsonPath('data.0.title', 'No answer from Morgan in time')
        ->assertJsonPath('data.0.body', 'Thursday, December 24’s visit left your list, and the day is free again.')
        ->assertJsonPath('data.0.visit_id', $this->scene->visit->id);
});

it('answers a late accept 409 proposal_closed and keeps the expiry', function () {
    Sanctum::actingAs($this->scene->customer);

    $this->postJson("/api/v1/proposals/{$this->proposal->id}/accept", ['option_id' => ProposalScene::option($this->proposal, '2026-12-26')], ($this->key)())
        ->assertConflict()
        ->assertJson(['code' => 'proposal_closed'])
        ->assertJsonPath('visit.status', 'needs_pro')
        ->assertJsonPath('visit.notice.code', 'looking_for_pro');

    // The 409 rolled back the request's own transaction, not the expiry committed before it.
    expiredOnRequest($this->scene);
    expect(DB::table('idempotency_keys')->count())->toBe(0)
        ->and(DB::table('notifications')->where('notifiable_id', $this->scene->customer->id)->value('data'))->toContain('time_ran_out');
});

it('expires before a request on the visit\'s draft', function () {
    $this->travelTo('2026-12-18 17:59:00');
    $draft = AssistantScene::proposalDraft($this->scene, $this->proposal, '2026-12-26');
    $this->travelTo('2026-12-18 18:00:01');
    Sanctum::actingAs($this->scene->customer);

    $this->postJson("/api/v1/change-drafts/{$draft->id}/confirm", [], ($this->key)())->assertConflict();

    expiredOnRequest($this->scene);
});

it('reloads a visit the scheduler expired after the bindings were read', function () {
    // The route bound the visit while Dana was still its pro. Then the scheduler expired the
    // proposal, before this middleware ran: it finds nothing late, and must still hand on the
    // visit as it is now, so the policy answers the released pro 404.
    $stale = $this->scene->fresh();
    app(ExpireProposal::class)->handle($this->proposal);

    $request = Request::create("/api/v1/visits/{$stale->id}");
    $route = (new Route('GET', 'api/v1/visits/{visit}', fn () => null))->bind($request);
    $route->setParameter('visit', $stale);
    $request->setRouteResolver(fn () => $route);
    $request->setUserResolver(fn () => $this->scene->pro);

    $seen = null;
    app(ExpireLateProposal::class)->handle($request, function () use ($route, &$seen) {
        $seen = $route->parameter('visit');

        return response('');
    });

    expect($seen)->toBeInstanceOf(Visit::class)
        ->and($seen->pro_id)->toBeNull()
        ->and($seen->status->value)->toBe('needs_pro');
});

it('changes nothing on a stranger\'s request', function () {
    Sanctum::actingAs(User::factory()->create());

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertNotFound();
    $this->postJson("/api/v1/proposals/{$this->proposal->id}/accept", ['option_id' => ProposalScene::option($this->proposal, '2026-12-26')], ($this->key)())
        ->assertNotFound();
    $this->getJson('/api/v1/visits')->assertOk()->assertJsonPath('data', []);

    stillLate($this->scene);
});

it('changes nothing before the deadline', function () {
    $this->travelTo('2026-12-18 17:59:59');
    Sanctum::actingAs($this->scene->customer);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertOk()->assertJsonPath('data.proposal.status', 'pending');
    $this->getJson('/api/v1/visits')->assertOk();

    expect(DB::table('reschedule_proposals')->value('status'))->toBe('pending')
        ->and($this->scene->fresh()->version)->toBe(2);
});

it('expires nothing while the switch is off', function () {
    config(['patchwell.flags.proposal_expiry' => false]);
    Sanctum::actingAs($this->scene->customer);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")
        ->assertOk()
        ->assertJsonPath('data.status', 'scheduled')
        ->assertJsonPath('data.proposal.status', 'pending')
        ->assertJsonPath('data.allowed_actions', ['request_person']);
    $this->getJson('/api/v1/visits')->assertOk()->assertJsonPath('data.0.status', 'scheduled');
    $this->postJson("/api/v1/proposals/{$this->proposal->id}/accept", ['option_id' => ProposalScene::option($this->proposal, '2026-12-26')], ($this->key)())
        ->assertConflict()
        ->assertJson(['code' => 'proposal_closed'])
        ->assertJsonPath('visit.status', 'scheduled');

    Sanctum::actingAs($this->scene->pro);
    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertOk();

    stillLate($this->scene);
});

it('reports a failed expiry and still answers', function () {
    Exceptions::fake();
    // A counter that is already wrong: the held day has no place to give back.
    DB::table('pro_days')->where('id', $this->scene->days['2026-12-26']->id)->update(['booked' => 0]);
    Sanctum::actingAs($this->scene->customer);

    $this->getJson("/api/v1/visits/{$this->scene->visit->id}")->assertOk()->assertJsonPath('data.status', 'scheduled');

    Exceptions::assertReported(fn (LogicException $e) => str_contains($e->getMessage(), 'has no place to give back'));
    expect(DB::table('reschedule_proposals')->value('status'))->toBe('pending')
        ->and($this->scene->fresh()->version)->toBe(2);
});

it('sits on every route with a visit, a proposal or a draft, after the bindings and before the policy and the idempotency check', function () {
    $router = app(Router::class);
    $routes = collect($router->getRoutes()->getRoutes())
        ->filter(fn (Route $route) => array_intersect($route->parameterNames(), ['visit', 'proposal', 'draft']) !== []);

    expect($routes->count())->toBe(12); // seven on a visit, three on a proposal, two on a draft

    foreach ($routes as $route) {
        $order = array_map(
            fn ($middleware) => is_string($middleware) ? explode(':', $middleware)[0] : $middleware::class,
            $router->gatherRouteMiddleware($route),
        );
        $at = fn (string $class) => array_search($class, $order, true);
        $name = $route->methods()[0].' '.$route->uri();

        expect($at(ExpireLateProposal::class))->not->toBeFalse("{$name} has no ExpireLateProposal")
            ->and($at(SubstituteBindings::class))->toBeLessThan($at(ExpireLateProposal::class), "{$name}: bindings after the expiry");
        if ($at(Authorize::class) !== false) {
            expect($at(ExpireLateProposal::class))->toBeLessThan($at(Authorize::class), "{$name}: policy before the expiry");
        }
        if ($at(Idempotency::class) !== false) {
            expect($at(ExpireLateProposal::class))->toBeLessThan($at(Idempotency::class), "{$name}: idempotency before the expiry");
        }
    }
});
