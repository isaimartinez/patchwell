<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// #14: a sign-in name is unique per brand, and a visit's customer and pro share its brand. The
// composite foreign keys make the database refuse a pro of another brand, whoever writes the row.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['email']);
            $table->unique(['brand', 'email']);
            $table->unique(['id', 'brand']); // what the visits' foreign keys point at
        });

        Schema::table('visits', function (Blueprint $table) {
            $table->string('brand')->default('patchwell');
        });

        // Existing visits take their customer's brand before the keys check them.
        DB::table('visits')->update([
            'brand' => DB::table('users')->select('brand')->whereColumn('users.id', 'visits.customer_id'),
        ]);

        Schema::table('visits', function (Blueprint $table) {
            $table->foreign(['customer_id', 'brand'])->references(['id', 'brand'])->on('users');
            $table->foreign(['pro_id', 'brand'])->references(['id', 'brand'])->on('users');
        });
    }

    public function down(): void
    {
        Schema::table('visits', function (Blueprint $table) {
            $table->dropForeign(['customer_id', 'brand']);
            $table->dropForeign(['pro_id', 'brand']);
            $table->dropColumn('brand');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['id', 'brand']);
            $table->dropUnique(['brand', 'email']);
            // Fails, and should, once one email exists in two brands: those people cannot be told
            // apart by email alone.
            $table->unique('email');
        });
    }
};
