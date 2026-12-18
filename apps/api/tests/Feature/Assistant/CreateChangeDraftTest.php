<?php

use App\Actions\CreateChangeDraft;
use App\Assistant\OfferedOption;
use App\Enums\VisitStatus;
use App\Exceptions\OptionUnavailable;
use App\Exceptions\VisitNotMovable;
use App\Features\SchedulingAssistant;
use App\Models\ChangeDraft;
use App\Models\ProposalOption;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Laravel\Pennant\Feature;
use Tests\Support\AssistantScene;
use Tests\Support\ProposalScene;

// The rule for saving a draft lives in the Action, not in the tool (CLAUDE.md, "Business rules go
// in Actions"). At the moment of the write the visit must still list "message_assistant" for
// the customer, and the option must still be one MoveOptions lists now (rules 10 and 11). 18:00
// UTC is 12:00 on Thursday, December 17 in Mexico City; Morgan's visit with Dana is on the 24th.

beforeEach(function () {
    $this->travelTo('2026-12-17 18:00:00');
    $this->scene = ProposalScene::make();
    AssistantScene::enable($this->scene->customer);
    $this->pd = fn (string $date) => new OfferedOption('pd_'.$this->scene->days[$date]->id, $this->scene->days[$date]->id, null, CarbonImmutable::parse($date));
    $this->create = fn (OfferedOption $option, ?Visit $visit = null) => app(CreateChangeDraft::class)->handle($visit ?? $this->scene->fresh(), $this->scene->customer, $option);
});

it('saves a draft for an option listed now, at the version it reads in its own transaction', function () {
    $stale = $this->scene->fresh();
    Visit::query()->whereKey($stale->id)->increment('version'); // changed after the caller read it

    $draft = ($this->create)(($this->pd)('2026-12-26'), $stale);

    expect($draft->visit_version)->toBe(2)
        ->and($draft->option_id)->toBe('pd_'.$this->scene->days['2026-12-26']->id);
});

it('refuses a visit that cannot get a draft, and saves nothing', function (Closure $change) {
    $change($this);

    expect(fn () => ($this->create)(($this->pd)('2026-12-26')))->toThrow(VisitNotMovable::class);

    $this->assertDatabaseCount('change_drafts', 0);
    $this->assertDatabaseCount('analytics_events', 0);
})->with([
    'cancelled' => [fn ($test) => Visit::query()->whereKey($test->scene->visit->id)->update(['status' => VisitStatus::Cancelled])],
    'completed' => [fn ($test) => Visit::query()->whereKey($test->scene->visit->id)->update(['status' => VisitStatus::Completed])],
    'its date passed' => [fn ($test) => Visit::query()->whereKey($test->scene->visit->id)->update(['scheduled_date' => '2026-12-16'])],
    'no pro' => [fn ($test) => Visit::query()->whereKey($test->scene->visit->id)->update(['status' => VisitStatus::NeedsPro, 'pro_id' => null])],
    'past the customer cutoff' => [fn ($test) => $test->travelTo('2026-12-22 16:00:00')],
    'the customer\'s flag off' => [fn ($test) => Feature::for($test->scene->customer)->deactivate(SchedulingAssistant::class)],
    'the assistant switched off' => [function () {
        config(['patchwell.flags.scheduling_assistant' => false]);
        Feature::flushCache();
    }],
]);

it('refuses an option MoveOptions no longer lists, and saves nothing', function (Closure $option) {
    expect(fn () => ($this->create)($option($this)))->toThrow(OptionUnavailable::class);

    $this->assertDatabaseCount('change_drafts', 0);
    expect(DB::table('analytics_events')->where('name', 'like', 'Change Draft%')->count())->toBe(0);
})->with([
    'a day of Dana\'s while her proposal is open' => [function ($test) {
        $test->scene->propose();

        return ($test->pd)('2026-12-27');
    }],
    'a date of a proposal that is no longer the open one' => [function ($test) {
        $old = $test->scene->propose();
        DB::table('reschedule_proposals')->where('id', $old->id)->update(['status' => 'expired']); // as #18 will
        $test->scene->propose(['2026-12-27', '2026-12-29']);
        $option = ProposalOption::query()->where('proposal_id', $old->id)->firstOrFail();

        return new OfferedOption($option->publicId(), $option->pro_day_id, $option->id, CarbonImmutable::parse('2026-12-26'));
    }],
    'a day that filled up' => [function ($test) {
        $test->scene->days['2026-12-26']->update(['booked' => 3]);

        return ($test->pd)('2026-12-26');
    }],
    'the visit\'s own day' => [fn ($test) => ($test->pd)('2026-12-24')],
    'today' => [fn ($test) => ($test->pd)('2026-12-17')],
]);

it('keeps the older pending draft when the new one is refused', function () {
    $older = AssistantScene::draft($this->scene, '2026-12-26');
    $this->scene->days['2026-12-27']->update(['booked' => 3]);

    expect(fn () => ($this->create)(($this->pd)('2026-12-27')))->toThrow(OptionUnavailable::class);
    expect(ChangeDraft::query()->sole()->is($older))->toBeTrue()
        ->and($older->fresh()->status->value)->toBe('pending');
});
