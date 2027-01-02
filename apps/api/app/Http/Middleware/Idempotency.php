<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Exceptions\FailedRequest;
use App\Http\Problem;
use App\Models\IdempotencyKey;
use App\Models\User;
use Closure;
use Illuminate\Database\DetectsConcurrencyErrors;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as IlluminateResponse;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Design, section 7, "Idempotency". The key is the first row written in the request's
 * transaction and the response is added to it before the commit. A failed request rolls back
 * and leaves no key, so it can be retried. A retry gets the saved response.
 *
 * This transaction is the outermost one, so it is the one that retries on a deadlock (section 6,
 * "Deadlocks"): Laravel retries only the outermost transaction, and an Action's own transaction
 * is nested in this one. The whole request runs again, up to `transaction_attempts` times.
 */
final class Idempotency
{
    use DetectsConcurrencyErrors;

    public function handle(Request $request, Closure $next): Response
    {
        $key = $request->header('Idempotency-Key');

        if (! is_string($key) || $key === '' || strlen($key) > 255 || ! mb_check_encoding($key, 'UTF-8')) {
            return Problem::response(400, 'idempotency_key_required');
        }

        /** @var User $user */
        $user = $request->user();
        // Without the flag, every body that is not UTF-8 would have the same fingerprint (#104).
        $fingerprint = hash('sha256', $request->method().' '.$request->path()."\n".json_encode(Arr::sortRecursive($request->all()), JSON_INVALID_UTF8_SUBSTITUTE));

        try {
            return DB::transaction(function () use ($request, $next, $user, $key, $fingerprint) {
                IdempotencyKey::query()->whereBelongsTo($user)->where('key', $key)->expired()->delete();

                $saved = IdempotencyKey::query()->whereBelongsTo($user)->where('key', $key)->first();
                if ($saved !== null) {
                    return $this->replay($saved, $fingerprint);
                }

                $row = IdempotencyKey::query()->create([
                    'user_id' => $user->id,
                    'key' => $key,
                    'fingerprint' => $fingerprint,
                    'created_at' => now(),
                ]);

                /** @var Response $response */
                $response = $next($request);

                if (! $response->isSuccessful()) {
                    // A deadlock was already turned into a 500 by the routing pipeline. Throw it
                    // again, so this transaction rolls back and runs the request once more.
                    $exception = $response instanceof JsonResponse || $response instanceof IlluminateResponse ? $response->exception : null;
                    if ($exception !== null && $this->causedByConcurrencyError($exception)) {
                        throw $exception;
                    }

                    throw new FailedRequest($response); // roll back, so no key is kept
                }

                $row->update(['status_code' => $response->getStatusCode(), 'body' => $response->getContent()]);

                return $response;
            }, config()->integer('patchwell.transaction_attempts'));
        } catch (FailedRequest $failed) {
            return $failed->response;
        } catch (UniqueConstraintViolationException) {
            // A retry that arrived while the first request ran. Its insert waited for that
            // transaction, which has committed by now, so its response is saved.
            return $this->replay(IdempotencyKey::query()->whereBelongsTo($user)->where('key', $key)->sole(), $fingerprint);
        }
    }

    private function replay(IdempotencyKey $saved, string $fingerprint): Response
    {
        if (! hash_equals($saved->fingerprint, $fingerprint)) {
            return Problem::response(422, 'idempotency_key_reused');
        }

        return new Response((string) $saved->body, (int) $saved->status_code, [
            'Content-Type' => 'application/json',
            'Idempotent-Replayed' => 'true',
        ]);
    }
}
