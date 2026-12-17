<?php

// The Expo web app runs on another origin (http://localhost:8081) and calls the API from the browser.

it('answers a preflight from the web app', function () {
    $this->call('OPTIONS', '/api/v1/visits', server: [
        'HTTP_ORIGIN' => 'http://localhost:8081',
        'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST',
        'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'authorization,content-type,idempotency-key',
    ])
        ->assertNoContent()
        ->assertHeader('Access-Control-Allow-Origin', '*')
        ->assertHeader('Access-Control-Allow-Headers', 'authorization,content-type,idempotency-key');
});

it('lets the browser read Retry-After and Idempotent-Replayed, even on an error', function () {
    $this->getJson('/api/v1/visits', ['Origin' => 'http://localhost:8081'])
        ->assertUnauthorized()
        ->assertHeader('Access-Control-Allow-Origin', '*')
        ->assertHeader('Access-Control-Expose-Headers', 'Retry-After, Idempotent-Replayed');
});
