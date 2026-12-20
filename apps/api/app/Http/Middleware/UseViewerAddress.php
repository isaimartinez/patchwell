<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Behind CloudFront and a load balancer, REMOTE_ADDR is the load balancer. CloudFront writes the
 * visitor's address and port in a header of its own (docs/deploy.md), and the load balancer only
 * accepts CloudFront, so that header is the one to read. X-Forwarded-For is never trusted: a
 * visitor can write it. With no header configured, as in local runs and tests, nothing changes.
 */
final class UseViewerAddress
{
    public function handle(Request $request, Closure $next): Response
    {
        $header = config('patchwell.proxy.viewer_address_header');
        $value = is_string($header) && $header !== '' ? $request->headers->get($header) : null;
        $ip = is_string($value) ? self::address($value) : null;

        if ($ip !== null) {
            $request->server->set('REMOTE_ADDR', $ip);
        }

        return $next($request);
    }

    /** "198.51.100.10:46532", "2001:db8::1:443" or "[2001:db8::1]:443" without its port. */
    private static function address(string $value): ?string
    {
        $colon = strrpos($value, ':');
        if ($colon === false) {
            return null;
        }

        $ip = trim(substr($value, 0, $colon), '[]');

        return filter_var($ip, FILTER_VALIDATE_IP) === false ? null : $ip;
    }
}
