<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // A person was asked to look at a visit. Nobody answers in the demo.
    public function up(): void
    {
        Schema::create('handoffs', function (Blueprint $table) {
            $table->ulid('id')->primary();
            $table->foreignUlid('visit_id')->constrained();
            $table->foreignId('user_id')->constrained();
            $table->string('reason');
            $table->string('via'); // buttons or assistant
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('handoffs');
    }
};
