<?php

namespace App\Providers;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\ServiceProvider;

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
    }
}
