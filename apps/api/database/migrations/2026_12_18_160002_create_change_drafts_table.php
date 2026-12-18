<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // A change the assistant prepared and only the customer's tap can make (design, sections 4
    // and 6). It holds no day. Closed once, by UPDATE ... WHERE status = 'pending'.
    public function up(): void
    {
        Schema::create('change_drafts', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('visit_id')->constrained();
            $table->foreignUlid('pro_day_id')->constrained('pro_days');
            $table->foreignUlid('proposal_option_id')->nullable()->constrained('proposal_options'); // answering a proposal
            // The option as it was offered (`pd_…` or `po_…`), so the confirm hands it to the same
            // move Action as the buttons.
            $table->string('option_id');
            // The visit's version when the draft was made. The confirm moves the visit only at it.
            $table->unsignedInteger('visit_version');
            $table->string('status')->default('pending');
            $table->timestamp('expires_at');
            $table->timestamps();
        });

        // One pending draft per visit. A partial index, written in SQL because the schema builder
        // has none. This statement runs as is on SQLite and PostgreSQL.
        DB::statement("CREATE UNIQUE INDEX change_drafts_one_pending ON change_drafts (visit_id) WHERE status = 'pending'");
    }

    public function down(): void
    {
        Schema::dropIfExists('change_drafts');
    }
};
