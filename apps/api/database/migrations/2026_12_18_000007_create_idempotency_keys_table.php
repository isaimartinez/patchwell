<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Design, section 7, "Idempotency". A row exists only for a request that succeeded.
    public function up(): void
    {
        Schema::create('idempotency_keys', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained();
            $table->string('key');
            $table->string('fingerprint', 64); // sha256 of the method, path and body
            $table->unsignedSmallInteger('status_code')->nullable();
            $table->longText('body')->nullable();
            $table->timestamp('created_at');

            // A retry is recognized.
            $table->unique(['user_id', 'key']);
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('idempotency_keys');
    }
};
