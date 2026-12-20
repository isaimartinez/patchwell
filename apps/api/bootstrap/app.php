<?php

use App\Http\Middleware\ExpireLateProposal;
use App\Http\Middleware\Idempotency;
use App\Http\Middleware\UseViewerAddress;
use App\Http\Problem;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Auth\Middleware\Authorize;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\HttpResponseException;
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

        // Behind CloudFront, the visitor's address is in a header (docs/deploy.md).
        $middleware->prepend(UseViewerAddress::class);

        // Laravel sorts route middleware by this list, whatever order a route names them in. A late
        // proposal is expired after the route bindings and before the policy, so the policy sees
        // the fresh visit, and before Idempotency, so its transaction cannot roll the expiry back
        // (#18, design section 6).
        $middleware->prependToPriorityList(Authorize::class, ExpireLateProposal::class);
        $middleware->appendToPriorityList(Authorize::class, Idempotency::class);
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

        // Everything else. One body for every 404, so it does not tell a missing record from
        // someone else's. A failure never shows its message: it is in the log, not the response.
        $exceptions->render(function (Throwable $e, Request $request) {
            if (! $request->is('api/*') || $e instanceof HttpResponseException) {
                return null;
            }

            $status = $e instanceof HttpExceptionInterface ? $e->getStatusCode() : 500;
            $code = match (true) {
                $status === 403 => 'wrong_role',
                $status === 404 => 'not_found',
                $status === 405 => 'method_not_allowed',
                $status === 429 => 'rate_limited',
                $status >= 500 => 'server_error',
                default => 'bad_request',
            };

            /** @var array<string, string> $headers */
            $headers = $e instanceof HttpExceptionInterface
                ? array_intersect_key($e->getHeaders(), array_flip(['Retry-After', 'Allow']))
                : [];

            return Problem::response($status, $code, headers: $headers);
        });
    })->create();
