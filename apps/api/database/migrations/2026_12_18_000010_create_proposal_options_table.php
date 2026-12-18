<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // The days a proposal offers. Each one holds a place on its pro day while the proposal is open.
    public function up(): void
    {
        Schema::create('proposal_options', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('proposal_id')->constrained('reschedule_proposals');
            $table->foreignUlid('pro_day_id')->constrained('pro_days');

            // No repeated dates in a proposal.
            $table->unique(['proposal_id', 'pro_day_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('proposal_options');
    }
};
