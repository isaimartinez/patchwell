<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Actions\ExpireProposal;
use App\Models\ChangeDraft;
use App\Models\RescheduleProposal;
use App\Models\User;
use App\Models\Visit;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * A late proposal never looks open (#18, design section 6, "Two people acting at once"). Before
 * a request on a `{visit}`, `{proposal}` or `{draft}` by the visit's customer or current pro, the
 * visit's late pending proposal is expired in a transaction of its own, committed before the
 * request goes on. The priority list in bootstrap/app.php runs this after the route bindings and
 * before `can:` and Idempotency, so the policy sees the fresh visit (a released pro gets 404) and
 * a 409 later in the request cannot roll the expiry back. Anyone else causes no write. While
 * `patchwell.flags.proposal_expiry` is off it does nothing. A failed expiry is reported and the
 * request goes on with the proposal as it was.
 */
final class ExpireLateProposal
{
    private const BOUND = ['visit', 'proposal', 'draft'];

    public function __construct(private readonly ExpireProposal $expire) {}

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $route = $request->route();

        if (! config()->boolean('patchwell.flags.proposal_expiry') || ! $user instanceof User || ! $route instanceof Route) {
            return $next($request);
        }

        $visitId = $this->visitId($route);
        $visit = $visitId === null ? null : Visit::query()->find($visitId);

        if ($visit === null) {
            return $next($request);
        }

        if ($visit->isCustomer($user) || $visit->isPro($user)) {
            $late = RescheduleProposal::query()->where('visit_id', $visit->id)->lateAt(CarbonImmutable::now())->latest('id')->first();

            if ($late !== null) {
                try {
                    $this->expire->handle($late);
                } catch (Throwable $e) {
                    report($e);
                }
            }
        }

        // Always, even when this request expired nothing and whoever asks is no longer the visit's
        // pro: the scheduler or an answer may have changed the visit since the bindings were read.
        // Only a read, so a stranger still causes no write.
        $this->refreshBindings($route);

        return $next($request);
    }

    private function visitId(Route $route): ?string
    {
        foreach (self::BOUND as $name) {
            $bound = $route->parameter($name);

            if ($bound instanceof Visit) {
                return $bound->id;
            }
            if ($bound instanceof RescheduleProposal || $bound instanceof ChangeDraft) {
                return $bound->visit_id;
            }
        }

        return null;
    }

    /** The policy and the controller then read the visit as the expiry left it. */
    private function refreshBindings(Route $route): void
    {
        foreach (self::BOUND as $name) {
            $bound = $route->parameter($name);

            if ($bound instanceof Model) {
                $route->setParameter($name, $bound->fresh() ?? $bound);
            }
        }
    }
}
