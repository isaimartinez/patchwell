<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // #17: when the pro first moved the visit or offered dates. From then on `original_date` stays
    // where it was, even when the customer moves the visit (design, section 6).
    public function up(): void
    {
        Schema::table('visits', function (Blueprint $table) {
            $table->timestamp('pro_tried_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('visits', function (Blueprint $table) {
            $table->dropColumn('pro_tried_at');
        });
    }
};
