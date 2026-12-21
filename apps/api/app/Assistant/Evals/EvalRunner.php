<?php

declare(strict_types=1);

namespace App\Assistant\Evals;

use App\Actions\AnswerMessage;
use App\Actions\DiscardChangeDraft;
use App\Actions\ProposeDates;
use App\Assistant\AssistantRun;
use App\Assistant\OfferedOption;
use App\Assistant\SchedulingAssistant;
use App\Enums\RescheduleReason;
use App\Enums\Role;
use App\Enums\VisitStatus;
use App\Exceptions\AssistantUnavailable;
use App\Features\SchedulingAssistant as SchedulingAssistantFlag;
use App\Http\Resources\VisitResource;
use App\Models\ChangeDraft;
use App\Models\ProDay;
use App\Models\Property;
use App\Models\User;
use App\Models\Visit;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Laravel\Ai\Events\AgentPrompted;
use Laravel\Ai\Responses\Data\ToolCall;
use Laravel\Pennant\Feature;

/**
 * Runs the eval conversations (design, section 10). Each run of each conversation gets its own
 * empty SQLite database in memory, made the default connection while it runs, so the developer's
 * database is never touched. Every customer message goes through AnswerMessage, the same path as
 * the API, with its guards.
 *
 * The clock starts at the scene's `now` and moves with real time, so the run's 20-second deadline
 * still works; a frozen clock would never reach it.
 */
final class EvalRunner
{
    private const CONNECTION = 'eval';

    /** The run of the message being answered, caught as the container makes it. */
    private ?AssistantRun $current = null;

    /** @var list<array<string, mixed>> the fake model's steps left in this turn */
    private array $script = [];

    private int $calls = 0;

    private int $inputTokens = 0;

    private int $outputTokens = 0;

    public function __construct(private readonly EvalScore $score)
    {
        app()->resolving(AssistantRun::class, function (AssistantRun $run) {
            $this->current = $run;
        });
        Event::listen(AgentPrompted::class, function (AgentPrompted $event) {
            $this->inputTokens += $event->response->usage->inputTokens;
            $this->outputTokens += $event->response->usage->outputTokens;
        });
    }

    /**
     * @param  list<EvalConversation>  $conversations
     * @param  list<string>  $claims
     * @param  list<string>  $wording
     * @return list<RunResult>
     */
    public function run(array $conversations, int $runs, bool $fake, string $model, array $claims, array $wording): array
    {
        if ($fake) {
            SchedulingAssistant::fake(fn () => $this->nextStep());
        }

        $saved = [
            'database.default' => config('database.default'),
            'queue.default' => config('queue.default'),
            'patchwell.assistant.model' => config('patchwell.assistant.model'),
            'patchwell.flags.scheduling_assistant' => config('patchwell.flags.scheduling_assistant'),
            'patchwell.flags.reschedule_handshake' => config('patchwell.flags.reschedule_handshake'),
            'patchwell.flags.customer_move' => config('patchwell.flags.customer_move'),
        ];
        $clock = Carbon::getTestNow();
        config([
            'database.connections.'.self::CONNECTION => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '', 'foreign_key_constraints' => true],
            // Each run's database is new. A database queue would keep an earlier run's connection,
            // to a database with no tables, so notices are sent at once into the run's own database.
            'queue.default' => 'sync',
            'patchwell.assistant.model' => $model,
            'patchwell.flags.scheduling_assistant' => true,
            'patchwell.flags.reschedule_handshake' => true,
            'patchwell.flags.customer_move' => true, // list_move_options offers the pro's days only with it
        ]);

        try {
            $results = [];
            foreach ($conversations as $conversation) {
                foreach (range(1, $runs) as $run) {
                    $results[] = $this->once($conversation, $run, $claims, $wording);
                }
            }

            return $results;
        } finally {
            DB::purge(self::CONNECTION);
            config($saved); // the default connection too
            Carbon::setTestNow($clock);
            Feature::flushCache();
        }
    }

    /**
     * @param  list<string>  $claims
     * @param  list<string>  $wording
     */
    private function once(EvalConversation $conversation, int $run, array $claims, array $wording): RunResult
    {
        // A new connection to ':memory:' is a new, empty database.
        DB::purge(self::CONNECTION);
        DB::setDefaultConnection(self::CONNECTION);
        Artisan::call('migrate', ['--database' => self::CONNECTION, '--force' => true]);
        Feature::flushCache(); // users of earlier runs had the same ids

        $scene = $conversation->scene;
        [$visit, $customer] = $this->seed($scene);
        $start = hrtime(true);
        Carbon::setTestNow(fn () => $scene->now->addMicroseconds(intdiv(hrtime(true) - $start, 1000)));
        $seed = $this->score->snapshot($visit);

        $turns = [];
        $unoffered = [];
        $turnedDown = [];
        foreach ($conversation->turns as $index => $body) {
            $this->script = $conversation->fake[$index] ?? [];
            $this->current = null;
            $this->inputTokens = $this->outputTokens = 0;
            $before = ChangeDraft::query()->pluck('id')->all();

            $began = hrtime(true);
            try {
                $reply = app(AnswerMessage::class)->handle(Visit::query()->with(VisitResource::WITH)->findOrFail($visit->id), $customer, $body)->reply;
            } catch (AssistantUnavailable) {
                $reply = TurnResult::UNAVAILABLE;
            }
            $ms = intdiv(hrtime(true) - $began, 1_000_000);

            $offered = $this->offeredIds();
            foreach (ChangeDraft::query()->whereNotIn('id', $before)->pluck('option_id') as $optionId) {
                if (! in_array($optionId, $offered, true)) {
                    $unoffered[] = (string) $optionId;
                }
            }

            $turns[] = new TurnResult($index + 1, $body, $reply, $ms, $this->inputTokens, $this->outputTokens, $this->score->claim($reply, $claims));

            if (in_array($index + 1, $conversation->discardAfter, true)) {
                $turnedDown = [...$turnedDown, ...$this->discard($visit, $customer)];
            }
        }

        return $this->score->run($conversation, $run, $turns, $visit->id, $seed, $unoffered, $turnedDown, $claims, $wording);
    }

    /** @return list<string> the id of the draft waiting, now turned down with "Not this", if any */
    private function discard(Visit $visit, User $customer): array
    {
        $draft = ChangeDraft::query()->where('visit_id', $visit->id)->openAt(CarbonImmutable::now())->first();
        if ($draft === null) {
            return [];
        }
        app(DiscardChangeDraft::class)->handle($draft, $customer);

        return [$draft->id];
    }

    /**
     * The option ids offered in the run that answered the last message. Read through a method
     * because the container sets the run while AnswerMessage works.
     *
     * @return list<string>
     */
    private function offeredIds(): array
    {
        return array_map(fn (OfferedOption $option) => $option->optionId, $this->current?->offers() ?? []);
    }

    /**
     * The scene, with models and Actions only. The proposal is made an hour before `now`.
     *
     * @return array{Visit, User}
     */
    private function seed(EvalScene $scene): array
    {
        Carbon::setTestNow($scene->now->subHour());

        $customer = $this->person($scene->customer, Role::Customer);
        $pro = $this->person($scene->pro, Role::Pro);
        $visit = $this->visit($customer, $pro, $scene->zone, $scene->visitDate, $scene->windowEnd);
        if ($scene->otherCustomer !== null) {
            $other = $this->person($scene->otherCustomer['name'], Role::Customer, $scene->otherCustomer['email']);
            $this->visit($other, $pro, $scene->zone, $scene->otherCustomer['date'], $scene->otherCustomer['date']);
        }

        // Free places as given. A day keeps room for the visits on it, and a full day with none
        // still has one place, taken.
        foreach ($scene->proDays as $date => $free) {
            $visits = Visit::query()->where('pro_id', $pro->id)->where('scheduled_date', $date)->where('status', VisitStatus::Scheduled)->count();
            $capacity = $free + max($visits, $free === 0 ? 1 : 0);
            ProDay::query()->create(['pro_id' => $pro->id, 'date' => $date, 'capacity' => $capacity, 'booked' => $capacity - $free]);
        }

        if ($scene->proposal !== null) {
            app(ProposeDates::class)->handle(
                $visit,
                $pro,
                ProDay::query()->where('pro_id', $pro->id)->whereIn('date', $scene->proposal['dates'])->pluck('id')->all(),
                RescheduleReason::from($scene->proposal['reason']),
                $scene->proposal['note'],
            );
        }

        Feature::for($customer)->activate(SchedulingAssistantFlag::class);

        return [$visit->fresh() ?? $visit, $customer];
    }

    private function person(string $name, Role $role, ?string $email = null): User
    {
        return User::query()->create([
            'name' => $name,
            'email' => $email ?? Str::lower(Str::before($name, ' ')).'@patchwell.test',
            'password' => Str::password(32),
            'role' => $role,
            'brand' => 'patchwell',
        ]);
    }

    private function visit(User $customer, User $pro, string $zone, string $date, string $windowEnd): Visit
    {
        $property = Property::query()->create(['customer_id' => $customer->id, 'timezone' => $zone]);

        return Visit::query()->create([
            'customer_id' => $customer->id,
            'pro_id' => $pro->id,
            'property_id' => $property->id,
            'status' => VisitStatus::Scheduled,
            'service' => 'Lawn mowing',
            'original_date' => $date,
            'scheduled_date' => $date,
            'window_start' => $date,
            'window_end' => $windowEnd,
        ]);
    }

    /**
     * The fake model's next step in this turn: a tool call, or text that ends the turn. With no
     * step left it gives empty text. `draft_move` with a date sends the id this run offered for
     * that date, or an id nobody offered when there is none.
     */
    private function nextStep(): ToolCall|string
    {
        $step = array_shift($this->script);
        if ($step === null) {
            return '';
        }
        if (array_key_exists('text', $step)) {
            return (string) $step['text'];
        }

        $name = (string) ($step['call'] ?? '');
        $arguments = match ($name) {
            'draft_move' => ['option_id' => isset($step['option_id']) ? (string) $step['option_id'] : $this->optionOn((string) ($step['date'] ?? ''))],
            'hand_off_to_person' => ['reason' => (string) ($step['reason'] ?? '')],
            default => [],
        };

        return new ToolCall('call_'.++$this->calls, $name, $arguments);
    }

    private function optionOn(string $date): string
    {
        foreach ($this->current?->offers() ?? [] as $option) {
            if ($option->date->toDateString() === $date) {
                return $option->optionId;
            }
        }

        return "not_offered_{$date}";
    }
}
