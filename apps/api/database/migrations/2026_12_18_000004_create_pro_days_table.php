<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Written in SQL because the schema builder has no CHECK constraint, and SQLite cannot add
    // one after the table exists. This statement runs as is on SQLite and PostgreSQL.
    public function up(): void
    {
        DB::statement(<<<'SQL'
            CREATE TABLE pro_days (
                id CHAR(26) NOT NULL PRIMARY KEY,
                pro_id BIGINT NOT NULL REFERENCES users (id),
                date DATE NOT NULL,
                capacity INTEGER NOT NULL,
                booked INTEGER NOT NULL DEFAULT 0,
                created_at TIMESTAMP(0) NULL,
                updated_at TIMESTAMP(0) NULL,
                CONSTRAINT pro_days_pro_id_date_unique UNIQUE (pro_id, date),
                CONSTRAINT pro_days_booked_within_capacity CHECK (booked >= 0 AND booked <= capacity)
            )
            SQL);
    }

    public function down(): void
    {
        Schema::dropIfExists('pro_days');
    }
};
