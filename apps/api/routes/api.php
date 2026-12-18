<?php

// Every route here is served under /api/v1. The contract is in docs/system-design.md, section 7.

use App\Http\Controllers\HandoffController;
use App\Http\Controllers\MoveController;
use App\Http\Controllers\ProposalController;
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
        Route::get('/visits/{visit}/move-options', [MoveController::class, 'options'])->middleware('can:move,visit');
    });

    // Authorized before the idempotency check, so someone else's visit answers 404 like a missing one.
    Route::post('/visits/{visit}/handoff', HandoffController::class)
        ->middleware(['throttle:changes', 'can:requestPerson,visit', Idempotency::class]);

    // The customer changes the date: to a day the pro has room, or to one of the open proposal's.
    Route::post('/visits/{visit}/move', [MoveController::class, 'move'])
        ->middleware(['throttle:changes', 'can:move,visit', Idempotency::class]);

    // The customer answers a pro's dates. Same order: someone else's proposal is a 404.
    Route::middleware(['throttle:changes', 'can:answer,proposal', Idempotency::class])->group(function () {
        Route::post('/proposals/{proposal}/accept', [ProposalController::class, 'accept']);
        Route::post('/proposals/{proposal}/decline', [ProposalController::class, 'decline']);
    });
});
