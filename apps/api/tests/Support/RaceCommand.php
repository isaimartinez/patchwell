<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Actions\AcceptProposal;
use App\Actions\DeclineProposal;
use App\Actions\WithdrawProposal;
use App\Exceptions\ProposalClosed;
use App\Exceptions\VisitChanged;
use App\Exceptions\VisitConflict;
use App\Models\ProposalOption;
use App\Models\RescheduleProposal;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\Events\TransactionCommitting;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use InvalidArgumentException;

/**
 * Test only. Answers or withdraws a proposal in a process of its own, so two of them can race on PostgreSQL
 * (tests/Race). Registered only by tests/Support/race.php, never by the app. The pauses are
 * `pg_sleep` calls made from listeners, so the window between reading and writing is certain
 * and no production code waits for a test.
 */
final class RaceCommand extends Command
{
    protected $signature = 'race:answer
        {answer : accept or decline, by the customer, or withdraw, by the visit\'s pro (#17)}
        {proposal : the proposal id}
        {option? : the po_ option id, for accept}
        {--pause-after-read=0 : seconds to wait right after the Action reads the proposal}
        {--hold-before-commit=0 : seconds to wait, holding its row locks, before the commit}
        {--now= : an ISO time this process\'s clock stays at, such as a second before the deadline (#18)}';

    public function handle(AcceptProposal $accept, DeclineProposal $decline, WithdrawProposal $withdraw): int
    {
        if (is_string($now = $this->option('now')) && $now !== '') {
            Carbon::setTestNow(CarbonImmutable::parse($now));
        }
        $this->pauseAfterRead((float) $this->option('pause-after-read'));
        $this->holdBeforeCommit((float) $this->option('hold-before-commit'));

        $proposal = RescheduleProposal::query()->with(['visit.customer', 'visit.pro'])->findOrFail($this->argument('proposal'));
        $customer = $proposal->visit->customer;

        try {
            $visit = match ($this->argument('answer')) {
                'accept' => $accept->handle($proposal, ProposalOption::query()->findOrFail(substr((string) $this->argument('option'), 3)), $customer),
                'decline' => $decline->handle($proposal, $customer),
                'withdraw' => $withdraw->handle($proposal, $proposal->visit->pro ?? throw new InvalidArgumentException('The visit has no pro.')),
                default => throw new InvalidArgumentException('Answer accept, decline or withdraw.'),
            };
        } catch (VisitConflict $conflict) {
            $this->line((string) json_encode(['outcome' => $conflict->problemCode(), 'stopped_by' => match (true) {
                $conflict instanceof ProposalClosed && $conflict->getMessage() === ProposalClosed::WHEN_READ => 'read',
                $conflict instanceof ProposalClosed && $conflict->getMessage() === ProposalClosed::WHEN_WRITTEN => 'status_guard',
                $conflict instanceof VisitChanged => 'version_guard',
                default => 'other',
            }]));

            return 2;
        }

        $this->line((string) json_encode(['outcome' => 'ok', 'status' => $visit->status->value]));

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
