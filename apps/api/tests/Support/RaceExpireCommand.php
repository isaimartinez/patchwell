<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Actions\ExpireProposal;
use App\Exceptions\ProposalClosed;
use App\Exceptions\VisitChanged;
use App\Exceptions\VisitConflict;
use App\Models\RescheduleProposal;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\Events\TransactionCommitting;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

/**
 * Test only. Expires a proposal in a process of its own, as the scheduler or a request would, so
 * it can race an answer on PostgreSQL (tests/Race, #18). Registered only by tests/Support/race.php,
 * never by the app. `--now` freezes this process's clock, so it can be past the deadline while
 * the answer's process is still before it. The pauses are `pg_sleep` calls made from listeners,
 * as in RaceCommand. It prints one JSON line: `ok`, `nothing` when the Action found nothing to
 * expire, or a 409 code with the check that stopped it.
 */
final class RaceExpireCommand extends Command
{
    protected $signature = 'race:expire
        {proposal : the proposal id}
        {--now= : an ISO time this process\'s clock stays at, such as a second after the deadline}
        {--pause-after-read=0 : seconds to wait right after the Action reads the proposal}
        {--hold-before-commit=0 : seconds to wait, holding its row locks, before the commit}';

    public function handle(ExpireProposal $expire): int
    {
        if (is_string($now = $this->option('now')) && $now !== '') {
            Carbon::setTestNow(CarbonImmutable::parse($now));
        }
        $this->pauseAfterRead((float) $this->option('pause-after-read'));
        $this->holdBeforeCommit((float) $this->option('hold-before-commit'));

        try {
            $visit = $expire->handle(RescheduleProposal::query()->findOrFail($this->argument('proposal')));
        } catch (VisitConflict $conflict) {
            $this->line((string) json_encode(['outcome' => $conflict->problemCode(), 'stopped_by' => match (true) {
                $conflict instanceof ProposalClosed => 'status_guard',
                $conflict instanceof VisitChanged => 'version_guard',
                default => 'other',
            }]));

            return 2;
        }

        $this->line((string) json_encode($visit === null
            ? ['outcome' => 'nothing']
            : ['outcome' => 'ok', 'status' => $visit->status->value]));

        return self::SUCCESS;
    }

    private function pauseAfterRead(float $seconds): void
    {
        $paused = false;
        DB::listen(function (QueryExecuted $query) use ($seconds, &$paused) {
            if ($seconds <= 0 || $paused || $query->connection->transactionLevel() === 0
                || ! preg_match('/^select .* from "reschedule_proposals"/i', $query->sql)) {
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
