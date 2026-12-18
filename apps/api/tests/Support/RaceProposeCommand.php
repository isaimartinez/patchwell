<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Actions\ProposeDates;
use App\Enums\RescheduleReason;
use App\Exceptions\ProposalRefused;
use App\Exceptions\VisitChanged;
use App\Exceptions\VisitConflict;
use App\Exceptions\VisitNotMovable;
use App\Models\Visit;
use Illuminate\Console\Command;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\Events\TransactionCommitting;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

/**
 * Test only. The visit's pro offers dates in a process of its own, so it can race a customer's
 * move on PostgreSQL (tests/Race/MoveRaceTest.php). #17 puts ProposeDates behind an endpoint;
 * until then this runs the Action. Registered only by tests/Support/race.php, never by the app.
 * It prints one JSON line with the outcome and, for a loser, which check stopped it. The pauses
 * are `pg_sleep` calls made from listeners, as in RaceCommand.
 */
final class RaceProposeCommand extends Command
{
    protected $signature = 'race:propose
        {visit : the visit id}
        {days* : the pro day ids to offer, without their pd_ prefix}
        {--pause-after-read=0 : seconds to wait right after the Action reads the visit}
        {--hold-before-commit=0 : seconds to wait, holding its row locks, before the commit}';

    public function handle(ProposeDates $propose): int
    {
        $this->pauseAfterRead((float) $this->option('pause-after-read'));
        $this->holdBeforeCommit((float) $this->option('hold-before-commit'));

        $visit = Visit::query()->with('pro')->findOrFail($this->argument('visit'));
        /** @var list<string> $days */
        $days = array_values((array) $this->argument('days'));

        try {
            $propose->handle($visit, $visit->pro ?? throw new VisitNotMovable($visit), $days, RescheduleReason::Equipment, null);
        } catch (VisitConflict|VisitNotMovable $refused) {
            $this->line((string) json_encode(match (true) {
                $refused instanceof VisitChanged => ['outcome' => 'visit_changed', 'stopped_by' => 'version_guard'],
                $refused instanceof ProposalRefused => ['outcome' => $refused->problemCode(), 'stopped_by' => 'read'],
                $refused instanceof VisitConflict => ['outcome' => $refused->problemCode(), 'stopped_by' => 'other'],
                default => ['outcome' => 'visit_not_movable', 'stopped_by' => 'read'],
            }));

            return 2;
        }

        $this->line((string) json_encode(['outcome' => 'ok']));

        return self::SUCCESS;
    }

    private function pauseAfterRead(float $seconds): void
    {
        $paused = false;
        DB::listen(function (QueryExecuted $query) use ($seconds, &$paused) {
            if ($seconds <= 0 || $paused || $query->connection->transactionLevel() === 0
                || ! preg_match('/^select .* from "visits"/i', $query->sql)) {
                return;
            }
            $paused = true;
            $query->connection->select('select pg_sleep(?)', [$seconds]);
        });
    }

    private function holdBeforeCommit(float $seconds): void
    {
        Event::listen(function (TransactionCommitting $event) use ($seconds) {
            if ($seconds > 0) {
                $event->connection->select('select pg_sleep(?)', [$seconds]);
            }
        });
    }
}
