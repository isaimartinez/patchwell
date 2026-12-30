<?php

use App\Assistant\SchedulingAssistant;
use App\Models\AssistantMessage;
use App\Models\User;
use Illuminate\Auth\SessionGuard;
use Illuminate\Routing\Route as ApiRoute;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;

// #104: a value PostgreSQL refuses to read answers a 4xx, never a 500. SQLite accepts most of
// them, so the failures these tests stop show only on PostgreSQL. CI runs them on both.

beforeEach(function () {
    config(['patchwell.flags.pro_move' => true]);
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    $this->visit = '/api/v1/visits/'.$this->scene->visit->id;
    $this->day = fn (string $date) => 'pd_'.$this->scene->days[$date]->id;
    $this->key = fn () => ['Idempotency-Key' => (string) Str::uuid()];
    $this->cursor = fn (array $data) => rtrim(strtr(base64_encode((string) json_encode($data)), '+/', '-_'), '=');
});

it('answers 422 for a visit cursor with a date that does not exist', function (string $part, string $date) {
    Sanctum::actingAs($this->scene->customer);

    $this->getJson('/api/v1/visits?cursor='.($this->cursor)(['p' => $part, 'd' => $date, 'i' => $this->scene->visit->id]))
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors('cursor');
})->with(['upcoming', 'rest'])->with(['2026-02-31', '2026-13-01', '0000-01-01', "2026-12-24\n"]);

it('answers 422 for a notice cursor with a time or an id that cannot exist', function (string $time, string $id) {
    Sanctum::actingAs($this->scene->customer);

    $this->getJson('/api/v1/notifications?cursor='.($this->cursor)(['c' => $time, 'i' => $id]))
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors('cursor');
})->with([
    'a day that does not exist' => ['2026-02-31 10:00:00', '0197d3a0-0000-7000-8000-000000000000'],
    'the year zero' => ['0000-01-01 10:00:00', '0197d3a0-0000-7000-8000-000000000000'],
    'an hour that does not exist' => ['2026-12-17 25:00:00', '0197d3a0-0000-7000-8000-000000000000'],
    'a second that does not exist' => ['2026-12-17 10:00:61', '0197d3a0-0000-7000-8000-000000000000'],
    'an id of hyphens' => ['2026-12-17 10:00:00', str_repeat('-', 36)],
]);

it('answers 401 on every route for a token id no row can have', function (string $id) {
    $answers = collect(Route::getRoutes()->getRoutes())
        ->filter(fn (ApiRoute $route) => in_array('auth:sanctum', $route->gatherMiddleware(), true))
        ->mapWithKeys(function (ApiRoute $route) use ($id) {
            auth()->forgetGuards();
            $method = $route->methods()[0];
            $path = preg_replace('/\{\w+\}/', (string) Str::ulid(), $route->uri());

            return ["{$method} {$route->uri()}" => $this->withToken("{$id}|secret")->json($method, "/{$path}")->status()];
        });

    expect($answers)->toHaveKey('GET api/v1/visits')
        ->and($answers->reject(fn (int $status) => $status === 401)->all())->toBe([]);
})->with(['one over the largest' => '9223372036854775808', 'far over' => str_repeat('9', 40)]);

it('still reads the tokens it made, and answers 401 for the others', function () {
    $plain = User::factory()->create()->createToken('app')->plainTextToken;
    [$id, $secret] = explode('|', $plain, 2);
    $answer = function (string $token): int {
        auth()->forgetGuards();

        return $this->withToken($token)->getJson('/api/v1/visits')->status();
    };

    expect($answer($plain))->toBe(200)
        ->and($answer($secret))->toBe(200) // Sanctum also takes a token with no id
        ->and($answer(str_repeat('0', 30).$plain))->toBe(200)
        ->and($answer("{$id}|wrong"))->toBe(401)
        ->and($answer("9223372036854775807|{$secret}"))->toBe(401);
});

it('never reads a sign-in cookie: the token is the only way in', function (string $id) {
    $guard = auth()->guard('web');
    assert($guard instanceof SessionGuard);
    $cookie = [$guard->getRecallerName() => "{$id}|x|y"];

    $this->call('GET', '/api/v1/visits', cookies: $cookie)->assertUnauthorized();

    auth()->forgetGuards();
    $token = $this->scene->customer->createToken('app')->plainTextToken;
    $this->call('GET', '/api/v1/visits', cookies: $cookie, server: ['HTTP_AUTHORIZATION' => "Bearer {$token}"])->assertOk();
})->with(['not a number' => 'abc', 'over bigint' => '9223372036854775808']);

it('answers 422 for a move with text that is not UTF-8', function (string $role, string $field, string $text) {
    Sanctum::actingAs($role === 'pro' ? $this->scene->pro : $this->scene->customer);

    $this->post("{$this->visit}/move", [$field => $text] + ['option_id' => ($this->day)('2026-12-25'), 'reason' => 'weather', 'note' => 'Storms.'], ($this->key)())
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors($field);

    expect($this->scene->fresh()->version)->toBe(1);
})->with([
    'the pro\'s option' => ['pro', 'option_id', "pd_\xFF"],
    'the pro\'s note' => ['pro', 'note', "Storm\xFF"],
    'the customer\'s option' => ['customer', 'option_id', "pd_\xFF"],
]);

it('answers 422 for a proposal with text that is not UTF-8', function (string $field, string $error, mixed $value) {
    Sanctum::actingAs($this->scene->pro);

    $this->post("{$this->visit}/proposals", [$field => $value] + ['option_ids' => [($this->day)('2026-12-26')], 'reason' => 'weather', 'note' => 'Storms.'], ($this->key)())
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors($error);

    expect(DB::table('reschedule_proposals')->count())->toBe(0);
})->with([
    'a day' => ['option_ids', 'option_ids.0', ["pd_\xFF"]],
    'the note' => ['note', 'note', "Storm\xFF"],
]);

it('answers 422 for a proposal whose list has a key that is not UTF-8', function () {
    Sanctum::actingAs($this->scene->pro);

    $this->post("{$this->visit}/proposals", ['option_ids' => ["\xFF" => 'x'], 'reason' => 'weather'], ($this->key)())
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed']);
});

it('tells two bodies apart when both hold bytes that are not UTF-8', function () {
    Sanctum::actingAs($this->scene->customer);
    $key = ($this->key)();

    // A customer's note is ignored, so it is not validated.
    $this->post("{$this->visit}/move", ['option_id' => ($this->day)('2026-12-26'), 'note' => "\xFF"], $key)->assertOk();
    $this->post("{$this->visit}/move", ['option_id' => ($this->day)('2026-12-28'), 'note' => "\xFF"], $key)
        ->assertUnprocessable()
        ->assertJson(['code' => 'idempotency_key_reused']);
});

it('answers 422 for a sign-in with a list where a text goes', function (string $field) {
    $this->postJson('/api/v1/auth/token', [$field => ['x']] + ['email' => 'morgan@patchwell.test', 'brand' => 'patchwell'])
        ->assertUnprocessable()
        ->assertJsonValidationErrors($field);
})->with(['email', 'brand']);

it('answers 422 for a message that is not UTF-8', function () {
    AssistantScene::enable($this->scene->customer);
    Http::preventStrayRequests();
    SchedulingAssistant::fake(['Which day works better for you?'])->preventStrayPrompts();
    Sanctum::actingAs($this->scene->customer);

    $this->post("{$this->visit}/assistant/messages", ['body' => "Storm\xFF"])
        ->assertUnprocessable()
        ->assertJson(['code' => 'validation_failed'])
        ->assertJsonValidationErrors('body');

    expect(AssistantMessage::query()->count())->toBe(0);
});

it('answers 400 for an idempotency key that is not UTF-8', function () {
    Sanctum::actingAs($this->scene->customer);

    $this->postJson("{$this->visit}/handoff", ['reason' => 'asked_for_person'], ['Idempotency-Key' => "key-\xFF"])
        ->assertBadRequest()
        ->assertJson(['code' => 'idempotency_key_required']);
});

// The rest never failed. They are here so that they stay that way.

it('answers a sign-in with an email that cannot be read like any other bad one', function (string $email, int $status) {
    $this->post('/api/v1/auth/token', ['email' => $email, 'brand' => 'patchwell'])->assertStatus($status);
})->with([
    'not UTF-8' => ["mor\xFFgan@patchwell.test", 422],
    'a NUL character' => ["mor\0gan@patchwell.test", 404],
]);

it('does not fail on a NUL character in a text', function () {
    AssistantScene::enable($this->scene->customer);
    Http::preventStrayRequests();
    SchedulingAssistant::fake(['Which day works better for you?'])->preventStrayPrompts();

    Sanctum::actingAs($this->scene->customer);
    $this->postJson("{$this->visit}/move", ['option_id' => "pd_\0abc"], ($this->key)())->assertConflict();
    $this->postJson("{$this->visit}/assistant/messages", ['body' => "Storm\0all day"])->assertOk();

    Sanctum::actingAs($this->scene->pro);
    $this->postJson("{$this->visit}/proposals", ['option_ids' => ["pd_\0abc"], 'reason' => 'weather'], ($this->key)())->assertConflict();
    $this->postJson("{$this->visit}/proposals", ['option_ids' => [($this->day)('2026-12-26')], 'reason' => 'weather', 'note' => "Storm\0all day"], ($this->key)())->assertCreated();
});

it('answers 404 for a path id that is not a ULID', function (string $id) {
    Sanctum::actingAs($this->scene->customer);

    $this->getJson("/api/v1/visits/{$id}")->assertNotFound();
    $this->postJson("/api/v1/proposals/{$id}/decline", [], ($this->key)())->assertNotFound();
    $this->postJson("/api/v1/change-drafts/{$id}/discard", [], ($this->key)())->assertNotFound();
})->with(['a word' => 'nope', 'a NUL character' => 'a%00b', 'too long' => str_repeat('9', 60)]);
