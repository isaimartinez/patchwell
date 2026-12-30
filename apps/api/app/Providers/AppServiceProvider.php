<?php

namespace App\Providers;

use App\Models\PersonalAccessToken;
use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Outside production, fail loudly on lazy loading, on attributes that were
        // not loaded and on attributes that are not fillable.
        Model::shouldBeStrict(! $this->app->isProduction());

        // Adding days to a date returns a new date and never changes the original.
        Date::use(CarbonImmutable::class);

        Sanctum::usePersonalAccessTokenModel(PersonalAccessToken::class);

        // Section 11. Limits are read on each request, so tests can lower them.
        foreach (['reads', 'changes'] as $kind) {
            RateLimiter::for($kind, fn (Request $request) => Limit::perMinute(config()->integer("patchwell.rate_limits.{$kind}"))
                ->by((string) ($request->user()?->getAuthIdentifier() ?? $request->ip())));
        }

        // Messages to the assistant (section 11): a minute and a day, each with its own key, so
        // one never uses up the other.
        RateLimiter::for('assistant', function (Request $request) {
            $user = (string) ($request->user()?->getAuthIdentifier() ?? $request->ip());

            return [
                Limit::perMinute(config()->integer('patchwell.rate_limits.assistant_per_minute'))->by("minute|{$user}"),
                Limit::perDay(config()->integer('patchwell.rate_limits.assistant_per_day'))->by("day|{$user}"),
            ];
        });

        // Per person and address, so switching between sample people on one machine still works. A
        // person is a brand and an email (#14). This runs before the validation, so a value can still
        // be a list (#104).
        RateLimiter::for('login', function (Request $request) {
            $text = fn (string $field) => is_string($value = $request->input($field)) ? trim($value) : '';

            return Limit::perMinute(config()->integer('patchwell.rate_limits.login'))
                ->by($text('brand').'|'.mb_strtolower($text('email')).'|'.$request->ip());
        });
    }
}
