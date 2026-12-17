<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        apiPrefix: 'api/v1',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // There is no login page. Without this, a request with no token and no
        // Accept header fails with a 500, because Laravel looks for a "login" route.
        $middleware->redirectGuestsTo(fn () => null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // One body for every 404, so it does not tell a missing record from someone else's.
        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            return $e->getStatusCode() === 404 && $request->is('api/*')
                ? response()->json(['message' => 'Not found.'], 404)
                : null;
        });
    })->create();
