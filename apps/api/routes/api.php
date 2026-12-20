<?php

// Every route here is served under /api/v1. The contract is in docs/system-design.md, section 7.
//
// Every route with a {visit}, {proposal} or {draft} first expires the visit's late proposal (#18).
// ExpireLateProposal is named last, but runs after the bindings and before `can:` and
// Idempotency: the priority list in bootstrap/app.php decides the order.

use App\Http\Controllers\AssistantMessageController;
use App\Http\Controllers\ChangeDraftController;
use App\Http\Controllers\HandoffController;
use App\Http\Controllers\MoveController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ProposalController;
use App\Http\Controllers\TokenController;
use App\Http\Controllers\VisitController;
use App\Http\Middleware\ExpireLateProposal;
use App\Http\Middleware\Idempotency;
use Illuminate\Support\Facades\Route;

Route::post('/auth/token', [TokenController::class, 'store'])->middleware('throttle:login');

Route::middleware('auth:sanctum')->group(function () {
    Route::delete('/auth/token', [TokenController::class, 'destroy'])->middleware('throttle:changes');

    Route::middleware('throttle:reads')->group(function () {
        // The requester's late proposals are expired by ListVisits, before it lists (#18).
        Route::get('/visits', [VisitController::class, 'index']);
        Route::get('/visits/{visit}', [VisitController::class, 'show'])->middleware(ExpireLateProposal::class);
        Route::get('/visits/{visit}/move-options', [MoveController::class, 'options'])->middleware(['can:move,visit', ExpireLateProposal::class]);
        // The user's own notices (#17).
        Route::get('/notifications', [NotificationController::class, 'index']);
    });

    // Authorized before the idempotency check, so someone else's visit answers 404 like a missing one.
    Route::post('/visits/{visit}/handoff', HandoffController::class)
        ->middleware(['throttle:changes', 'can:requestPerson,visit', Idempotency::class, ExpireLateProposal::class]);

    // The customer changes the date: to a day the pro has room, or to one of the open proposal's.
    // The visit's pro moves it inside the window, with `pro-move` (#17).
    Route::post('/visits/{visit}/move', [MoveController::class, 'move'])
        ->middleware(['throttle:changes', 'can:move,visit', Idempotency::class, ExpireLateProposal::class]);

    // The assistant (#16). No Idempotency-Key: a message never changes a visit (design, section 7).
    // Reading counts as a read; only sending counts against the assistant's own limits.
    Route::get('/visits/{visit}/assistant/messages', [AssistantMessageController::class, 'index'])
        ->middleware(['throttle:reads', 'can:messageAssistant,visit', ExpireLateProposal::class]);
    Route::post('/visits/{visit}/assistant/messages', [AssistantMessageController::class, 'store'])
        ->middleware(['throttle:assistant', 'can:messageAssistant,visit', ExpireLateProposal::class]);

    // The customer's answer to a draft. Same order: someone else's draft is a 404.
    Route::post('/change-drafts/{draft}/discard', [ChangeDraftController::class, 'discard'])
        ->middleware(['throttle:changes', 'can:discard,draft', Idempotency::class, ExpireLateProposal::class]);
    Route::post('/change-drafts/{draft}/confirm', [ChangeDraftController::class, 'confirm'])
        ->middleware(['throttle:changes', 'can:confirm,draft', Idempotency::class, ExpireLateProposal::class]);

    // The visit's pro offers other dates, with `pro-move` (#17). Same order: someone else's visit is a 404.
    Route::post('/visits/{visit}/proposals', [ProposalController::class, 'store'])
        ->middleware(['throttle:changes', 'can:propose,visit', Idempotency::class, ExpireLateProposal::class]);

    // The customer answers a pro's dates. Same order: someone else's proposal is a 404.
    Route::middleware(['throttle:changes', 'can:answer,proposal', Idempotency::class, ExpireLateProposal::class])->group(function () {
        Route::post('/proposals/{proposal}/accept', [ProposalController::class, 'accept']);
        Route::post('/proposals/{proposal}/decline', [ProposalController::class, 'decline']);
    });

    // The pro can make the date after all, with `pro-move` (#17).
    Route::post('/proposals/{proposal}/withdraw', [ProposalController::class, 'withdraw'])
        ->middleware(['throttle:changes', 'can:withdraw,proposal', Idempotency::class, ExpireLateProposal::class]);
});
