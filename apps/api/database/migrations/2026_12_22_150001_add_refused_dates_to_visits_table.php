<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // #71: the dates the visit's pro said they cannot make, so the customer is not offered them
    // again with that pro (design, rule 2). Null until there is one, and for a new pro.
    public function up(): void
    {
        Schema::table('visits', function (Blueprint $table) {
            $table->json('refused_dates')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('visits', function (Blueprint $table) {
            $table->dropColumn('refused_dates');
        });
    }
};
