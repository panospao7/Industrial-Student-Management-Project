<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * When set and in the future, form is closed for this student regardless of global state.
     */
    public function up(): void
    {
        Schema::table('intake_students', function (Blueprint $table) {
            $table->timestamp('form_closed_until')->nullable()->after('form_open_until');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('intake_students', function (Blueprint $table) {
            $table->dropColumn('form_closed_until');
        });
    }
};
