<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('track_selection_rules', function (Blueprint $table) {
            if (Schema::hasColumn('track_selection_rules', 'max_allowed')) {
                $table->dropColumn('max_allowed');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('track_selection_rules', function (Blueprint $table) {
            if (! Schema::hasColumn('track_selection_rules', 'max_allowed')) {
                $table->integer('max_allowed')->nullable();
            }
        });
    }
};
