<?php

// Every route here is served under /api/v1. The contract is in docs/system-design.md, section 7.

use App\Http\Controllers\HandoffController;
use App\Http\Controllers\TokenController;
use App\Http\Controllers\VisitController;
use App\Http\Middleware\Idempotency;
use Illuminate\Support\Facades\Route;

Route::post('/auth/token', [TokenController::class, 'store'])->middleware('throttle:login');

Route::middleware('auth:sanctum')->group(function () {
    Route::delete('/auth/token', [TokenController::class, 'destroy'])->middleware('throttle:changes');

    Route::middleware('throttle:reads')->group(function () {
        Route::get('/visits', [VisitController::class, 'index']);
        Route::get('/visits/{visit}', [VisitController::class, 'show']);
    });

    // Authorized before the idempotency check, so someone else's visit answers 404 like a missing one.
    Route::post('/visits/{visit}/handoff', HandoffController::class)
        ->middleware(['throttle:changes', 'can:requestPerson,visit', Idempotency::class]);
});
