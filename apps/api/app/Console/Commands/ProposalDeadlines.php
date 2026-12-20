<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\ExpireProposal;
use App\Actions\RemindProposal;
use App\Enums\ProposalStatus;
use App\Models\RescheduleProposal;
use Carbon\CarbonImmutable;
use Illuminate\Console\Command;
use Throwable;

/**
 * Run every minute by the scheduler while `patchwell.flags.proposal_expiry` is on (#18, design
 * section 7, "Expiry"). Reminds each open proposal past halfway to its deadline, once, and
 * expires each pending one past its deadline (row 8). Each proposal is its own transaction, and
 * every write is conditional, so a second run, or one that overlaps, changes nothing. One that
 * fails is reported and the rest go on; any failure makes the exit code 1.
 */
final class ProposalDeadlines extends Command
{
    protected $signature = 'patchwell:proposal-deadlines';

    protected $description = 'Remind halfway to the deadline, and expire proposals past it';

    public function handle(RemindProposal $remind, ExpireProposal $expire): int
    {
        if (! config()->boolean('patchwell.flags.proposal_expiry')) {
            $this->info('The proposal expiry switch is off (PATCHWELL_PROPOSAL_EXPIRY). Nothing was changed.');

            return self::SUCCESS;
        }

        $now = CarbonImmutable::now();
        $reminded = $expired = $failed = 0;

        $due = RescheduleProposal::query()
            ->where('status', ProposalStatus::Pending)
            ->whereNull('reminded_at')
            ->where('expires_at', '>', $now)
            ->lazyById()
            ->filter(fn (RescheduleProposal $proposal) => $now->greaterThanOrEqualTo($proposal->halfway()));

        foreach ($due as $proposal) {
            try {
                $reminded += $remind->handle($proposal) ? 1 : 0;
            } catch (Throwable $e) {
                report($e);
                $failed++;
            }
        }

        foreach (RescheduleProposal::query()->lateAt($now)->lazyById() as $proposal) {
            try {
                $expired += $expire->handle($proposal) === null ? 0 : 1;
            } catch (Throwable $e) {
                report($e);
                $failed++;
            }
        }

        $this->info("Reminded {$reminded}, expired {$expired}, failed {$failed}.");

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
