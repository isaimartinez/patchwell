<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\AssignPro as AssignProAction;
use App\Exceptions\AssignRefused;
use App\Exceptions\VisitChanged;
use App\Models\User;
use App\Models\Visit;
use App\Visits\DateLabels;
use Illuminate\Console\Command;

/**
 * Gives a visit that needs a pro to another pro of its brand, on the same date (row 10, #18). The
 * demo has no pro matching, so a person runs it. Any refusal is printed with why and exits 1, and
 * nothing is changed; a second run finds the visit scheduled and refuses.
 */
final class AssignPro extends Command
{
    protected $signature = 'patchwell:assign-pro
        {visit : The id of a visit that needs a pro}
        {--pro= : The email of a pro of the visit\'s brand. Without it, the brand\'s first pro with room on the date, other than the released one}';

    protected $description = 'Give a visit that needs a pro to another pro of its brand, on the same date';

    public function handle(AssignProAction $assign): int
    {
        // Row 10 needs the app of #18's last PR: while the switch is off, a customer would see a new
        // pro with no word why, so nothing is assigned.
        if (! config()->boolean('patchwell.flags.proposal_expiry')) {
            $this->error('The proposal expiry switch is off (PATCHWELL_PROPOSAL_EXPIRY), so no pro is assigned: the app does not show row 10 yet.');

            return self::FAILURE;
        }

        $id = (string) $this->argument('visit');
        $visit = Visit::query()->find($id);
        if ($visit === null) {
            $this->error("No visit has the id {$id}.");

            return self::FAILURE;
        }

        $pro = null;
        $email = $this->option('pro');
        if (is_string($email)) {
            // Emails are unique per brand (#14): the visit's brand first, else whoever has it, so a
            // pro of another brand is refused by name.
            $people = User::query()->where('email', $email)->orderBy('id')->get();
            $pro = $people->firstWhere('brand', $visit->brand) ?? $people->first();
            if ($pro === null) {
                $this->error("No user has the email {$email}.");

                return self::FAILURE;
            }
        }

        try {
            $visit = $assign->handle($visit, $pro);
        } catch (AssignRefused $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        } catch (VisitChanged $e) {
            $this->error($e->getMessage().' Nothing was changed.');

            return self::FAILURE;
        }

        $this->info("{$visit->pro?->name} took the visit on ".DateLabels::day($visit->scheduled_date).'.');

        return self::SUCCESS;
    }
}
