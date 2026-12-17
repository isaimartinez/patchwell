<?php

use App\Http\Problem;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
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

        // Errors are application/problem+json with a stable code (design, section 7, "Errors").
        $exceptions->render(fn (AuthenticationException $e, Request $request) => $request->is('api/*')
            ? Problem::response(401, 'unauthenticated')
            : null);

        $exceptions->render(fn (ValidationException $e, Request $request) => $request->is('api/*')
            ? Problem::response(422, 'validation_failed', ['errors' => $e->errors()])
            : null);

        // One body for every 404, so it does not tell a missing record from someone else's.
        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            $code = match ($e->getStatusCode()) {
                403 => 'wrong_role',
                404 => 'not_found',
                405 => 'method_not_allowed',
                429 => 'rate_limited',
                default => null,
            };

            /** @var array<string, string> $headers */
            $headers = array_intersect_key($e->getHeaders(), array_flip(['Retry-After', 'Allow']));

            return $code === null ? null : Problem::response($e->getStatusCode(), $code, headers: $headers);
        });
    })->create();
