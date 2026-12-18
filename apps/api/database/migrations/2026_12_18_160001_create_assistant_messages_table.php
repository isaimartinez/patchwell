<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // What the customer and the assistant wrote about a visit (design, section 9). Deleted after
    // 30 days by the daily `model:prune`.
    public function up(): void
    {
        Schema::create('assistant_messages', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('visit_id')->constrained();
            $table->string('role'); // customer or assistant
            $table->text('body');
            $table->timestamp('created_at');

            // The last messages of a visit, and the prune.
            $table->index(['visit_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('assistant_messages');
    }
};
