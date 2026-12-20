<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\ProposalStatus;
use App\Enums\VisitStatus;
use App\Models\ProDay;
use App\Models\ProposalOption;
use App\Models\Visit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

/**
 * Compares each pro day's `booked` with its real count, daily (#18, design section 11). The real
 * count is the pro's `scheduled` visits on that date plus the options of `pending` proposals that
 * hold the day, late ones too, since they hold until they expire (#17's ProposeDates holds them,
 * and the visit's own day stays booked). Each difference goes to the output and to the log as a
 * warning, and makes the exit code 1. It only reads: it never fixes a counter.
 */
final class CheckBooked extends Command
{
    protected $signature = 'patchwell:check-booked';

    protected $description = 'Report every pro day whose booked differs from its scheduled visits and held offers';

    public function handle(): int
    {
        $total = $differ = 0;

        $days = ProDay::query()
            ->select(['id', 'pro_id', 'date', 'booked'])
            ->selectSub(Visit::query()->selectRaw('count(*)')
                ->whereColumn('visits.pro_id', 'pro_days.pro_id')
                ->whereColumn('visits.scheduled_date', 'pro_days.date')
                ->where('visits.status', VisitStatus::Scheduled), 'visits')
            ->selectSub(ProposalOption::query()->selectRaw('count(*)')
                ->join('reschedule_proposals', 'reschedule_proposals.id', '=', 'proposal_options.proposal_id')
                ->whereColumn('proposal_options.pro_day_id', 'pro_days.id')
                ->where('reschedule_proposals.status', ProposalStatus::Pending), 'holds')
            ->lazyById();

        foreach ($days as $day) {
            $total++;
            $visits = (int) $day->getAttribute('visits');
            $holds = (int) $day->getAttribute('holds');
            $real = $visits + $holds;
            if ($day->booked === $real) {
                continue;
            }

            $differ++;
            $date = $day->date->toDateString();
            $this->error("Pro day {$day->id} (pro {$day->pro_id}, {$date}): booked {$day->booked}, real {$real} = {$visits} scheduled visits + {$holds} held offers.");
            Log::warning('A pro day\'s booked differs from its real count.', [
                'pro_day_id' => $day->id,
                'pro_id' => $day->pro_id,
                'date' => $date,
                'booked' => $day->booked,
                'real' => $real,
                'visits' => $visits,
                'holds' => $holds,
            ]);
        }

        if ($differ > 0) {
            $this->error("{$differ} of {$total} pro days differ from their scheduled visits and held offers.");

            return self::FAILURE;
        }

        $this->info("All {$total} pro days match their scheduled visits and held offers.");

        return self::SUCCESS;
    }
}
