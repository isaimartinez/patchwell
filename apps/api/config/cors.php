<?php

// The Expo web app calls the API from another origin. Auth is a bearer token, not a cookie,
// so any origin may call it. The browser may read the two headers the app acts on.

return [

    'paths' => ['api/*'],

    'allowed_methods' => ['*'],

    'allowed_origins' => ['*'],

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => ['Retry-After', 'Idempotent-Replayed'],

    'max_age' => 0,

    'supports_credentials' => false,

];
