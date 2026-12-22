<?php

// The numbers of the rules in docs/system-design.md. They are starting points and live here only.

return [

    // Customer moves close this many hours before `day_starts_at` on the visit day (rule 10).
    'customer_cutoff_hours' => 48,

    // Local time on the visit day that deadlines and cutoffs are measured to, in the property's zone.
    'day_starts_at' => '10:00',

    // Proposals (rules 5 to 9).
    'proposal' => [
        // The customer answers within this many hours, or by `day_starts_at` on the visit day or
        // on the first offered date if earlier (rule 7).
        'answer_hours' => 24,
        // ...but never in less than this many hours (rule 7).
        'min_answer_hours' => 2,
        // Local time on the visit day after which a pro can no longer propose (rule 8).
        'pro_cutoff' => '12:00',
        // Offered dates are at most this many days after the visit's current date (rule 6).
        'days_ahead' => 14,
        // One to this many dates per proposal (rule 4).
        'max_options' => 3,
        // Proposals per pro on the same visit, withdrawn ones included (rule 9).
        'per_pro' => 2,
        // Longest note (rule 5).
        'note_length' => 280,
    ],

    // The switch that turns a feature off for everyone at once (section 13). Pennant decides who
    // has it while the switch is on.
    'flags' => [
        'reschedule_handshake' => (bool) env('PATCHWELL_RESCHEDULE_HANDSHAKE', true),
        // Off until the evals pass (section 10). It also needs the handshake's switch.
        'scheduling_assistant' => (bool) env('PATCHWELL_SCHEDULING_ASSISTANT', false),
        'customer_move' => (bool) env('PATCHWELL_CUSTOMER_MOVE', true),
        // The pro's move inside the window, offered dates and withdraw (#17). On since the app has
        // them all (#17 PR D). phpunit.xml pins it off; tests turn it on where they need it.
        'pro_move' => (bool) env('PATCHWELL_PRO_MOVE', true),
        // Proposals past their deadline expire and halfway ones get a reminder (#18): the command
        // every minute and the check before each request. It acts for nobody in particular, so it
        // has no Pennant flag. On since the app has the new notices (#18 PR C). phpunit.xml pins it
        // off; tests turn it on where they need it.
        'proposal_expiry' => (bool) env('PATCHWELL_PROPOSAL_EXPIRY', true),
        // The days a reply offers, sent apart so the chat draws them as chips (#71). Off, the answer
        // has no `offered_days` and the chat shows the text. phpunit.xml pins it off.
        'assistant_days' => (bool) env('PATCHWELL_ASSISTANT_DAYS', true),
    ],

    // Requests per minute (section 11). Reads and changes are per user, login per email and IP.
    'rate_limits' => [
        'reads' => 60,
        'changes' => 20,
        'login' => 5,
        // Messages to the assistant, per user.
        'assistant_per_minute' => 10,
        'assistant_per_day' => 60,
    ],

    // The scheduling assistant (section 9).
    'assistant' => [
        // Haiku first; Sonnet only if Haiku misses the eval bar (section 10). No failover per request.
        'model' => env('PATCHWELL_ASSISTANT_MODEL', 'claude-haiku-5-5'),
        // Model steps per customer message.
        'max_steps' => 6,
        // Time for the whole answer. Each model request gets what is left of it.
        'seconds' => 20,
        // Longest customer message.
        'message_length' => 500,
        // Earlier messages sent with each new one.
        'history' => 10,
        // A draft waits this long for the customer's tap.
        'draft_minutes' => 15,
        // Messages are deleted after this many days by the daily `model:prune`.
        'retention_days' => 30,
        // Dollars per million tokens, for the cost in the eval report.
        'prices' => [
            'claude-haiku-5-5' => ['input' => 0.10, 'output' => 0.50],
            'claude-sonnet-5-5' => ['input' => 2.00, 'output' => 10.00],
        ],
    ],

    // How many times a change's transaction is tried on a deadlock (section 6). Over HTTP the
    // Idempotency middleware runs the whole request again; an Action run on its own retries itself.
    'transaction_attempts' => 3,

    // How long a saved Idempotency-Key answers retries (section 7, "Idempotency").
    'idempotency_key_hours' => 24,

    // Page size of every list.
    'page_size' => 20,

    // The public deploy (docs/deploy.md).
    'proxy' => [
        // The header that holds the visitor's address, written by CloudFront. Empty locally.
        'viewer_address_header' => env('PATCHWELL_VIEWER_ADDRESS_HEADER'),
    ],

    'demo' => [
        // Lets `patchwell:demo-reset` wipe and seed the database. On only in the public demo.
        'reset' => (bool) env('PATCHWELL_DEMO_RESET', false),
    ],

];
