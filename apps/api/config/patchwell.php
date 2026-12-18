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
        // Off until the app can open the picker (#15, second PR); the tests turn it on.
        'customer_move' => (bool) env('PATCHWELL_CUSTOMER_MOVE', false),
    ],

    // Requests per minute (section 11). Reads and changes are per user, login per email and IP.
    'rate_limits' => [
        'reads' => 60,
        'changes' => 20,
        'login' => 5,
    ],

    // How many times a change's transaction is tried on a deadlock (section 6). Over HTTP the
    // Idempotency middleware runs the whole request again; an Action run on its own retries itself.
    'transaction_attempts' => 3,

    // How long a saved Idempotency-Key answers retries (section 7, "Idempotency").
    'idempotency_key_hours' => 24,

    // Page size of every list.
    'page_size' => 20,

];
