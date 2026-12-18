<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // A pro's offer of other dates (design, sections 4 and 6). Closed once: accept, decline,
    // withdraw and expire all run UPDATE ... WHERE status = 'pending'.
    public function up(): void
    {
        Schema::create('reschedule_proposals', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('visit_id')->constrained();
            $table->foreignId('pro_id')->constrained('users');
            $table->date('missed_date'); // the visit's date the pro cannot make
            $table->string('reason');
            $table->string('note', 280)->nullable();
            $table->string('status')->default('pending');
            $table->date('accepted_date')->nullable();
            $table->timestamp('expires_at');
            $table->timestamp('reminded_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();

            // The expiry sweep.
            $table->index(['status', 'expires_at']);
            // Two proposals per pro on the same visit (rule 9).
            $table->index(['visit_id', 'pro_id']);
        });

        // One open proposal per visit. A partial index, written in SQL because the schema
        // builder has none. This statement runs as is on SQLite and PostgreSQL.
        DB::statement("CREATE UNIQUE INDEX reschedule_proposals_one_pending ON reschedule_proposals (visit_id) WHERE status = 'pending'");
    }

    public function down(): void
    {
        Schema::dropIfExists('reschedule_proposals');
    }
};
