<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('visits', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignId('customer_id')->constrained('users');
            $table->foreignId('pro_id')->nullable()->constrained('users'); // null when needs_pro
            $table->foreignId('property_id')->constrained();
            $table->string('status');
            $table->string('service');
            $table->date('original_date');
            $table->date('scheduled_date');
            $table->date('window_start');
            $table->date('window_end');
            $table->json('last_move')->nullable();
            $table->unsignedInteger('version')->default(1); // every change runs UPDATE ... WHERE version = ?
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            // Each side's list.
            $table->index(['customer_id', 'scheduled_date']);
            $table->index(['pro_id', 'scheduled_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visits');
    }
};
