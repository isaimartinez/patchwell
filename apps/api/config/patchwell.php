<?php

// The numbers of the rules in docs/system-design.md. They are starting points and live here only.

return [

    // Customer moves close this many hours before `day_starts_at` on the visit day (rule 10).
    'customer_cutoff_hours' => 48,

    // Local time on the visit day that deadlines and cutoffs are measured to, in the property's zone.
    'day_starts_at' => '10:00',

    // Requests per minute (section 11). Reads and changes are per user, login per email and IP.
    'rate_limits' => [
        'reads' => 60,
        'changes' => 20,
        'login' => 5,
    ],

    // How long a saved Idempotency-Key answers retries (section 7, "Idempotency").
    'idempotency_key_hours' => 24,

    // Page size of every list.
    'page_size' => 20,

];
