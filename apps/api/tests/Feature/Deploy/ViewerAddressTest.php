<?php

use Illuminate\Support\Facades\Route;

// In production the API sits behind CloudFront and a load balancer, so REMOTE_ADDR is the load
// balancer. The visitor's address comes from the header CloudFront writes (docs/deploy.md). The
// login limit is per email and address (section 11), so it needs the real one.

beforeEach(function () {
    Route::middleware('api')->get('/api/v1/test-ip', fn () => ['ip' => request()->ip()]);
});

it('uses the address CloudFront saw when the header is configured', function (string $header, string $ip) {
    config(['patchwell.proxy.viewer_address_header' => 'CloudFront-Viewer-Address']);

    $this->getJson('/api/v1/test-ip', ['CloudFront-Viewer-Address' => $header])
        ->assertOk()
        ->assertExactJson(['ip' => $ip]);
})->with([
    'IPv4' => ['198.51.100.10:46532', '198.51.100.10'],
    'IPv6' => ['2001:db8::1:443', '2001:db8::1'],
    'IPv6 in brackets' => ['[2001:db8::1]:443', '2001:db8::1'],
]);

it('ignores the header when it is not configured', function () {
    config(['patchwell.proxy.viewer_address_header' => null]);

    $this->getJson('/api/v1/test-ip', ['CloudFront-Viewer-Address' => '198.51.100.10:46532'])
        ->assertExactJson(['ip' => '127.0.0.1']);
});

it('ignores a value that is not an address', function () {
    config(['patchwell.proxy.viewer_address_header' => 'CloudFront-Viewer-Address']);

    $this->getJson('/api/v1/test-ip', ['CloudFront-Viewer-Address' => 'not-an-ip:80'])
        ->assertExactJson(['ip' => '127.0.0.1']);
});

it('never trusts X-Forwarded-For, which a visitor can write', function () {
    config(['patchwell.proxy.viewer_address_header' => 'CloudFront-Viewer-Address']);

    $this->getJson('/api/v1/test-ip', ['X-Forwarded-For' => '203.0.113.7'])
        ->assertExactJson(['ip' => '127.0.0.1']);
});
