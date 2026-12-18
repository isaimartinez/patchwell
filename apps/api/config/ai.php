<?php

// laravel/ai, published from the package and cut down to the one provider the assistant uses
// (design, section 9). The key is read here and nowhere else; tests use the fake model.

return [

    'default' => 'anthropic',

    'providers' => [
        'anthropic' => [
            'driver' => 'anthropic',
            'key' => env('ANTHROPIC_API_KEY'),
            'url' => env('ANTHROPIC_URL', 'https://api.anthropic.com/v1'),
        ],
    ],

];
