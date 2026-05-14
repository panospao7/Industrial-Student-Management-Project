<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // 0. Get current academic year ID for backfilling
        // If no year exists (e.g. empty DB), create one or fail gracefully (we'll assume one exists or insert default)
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        if (! $yearId) {
            // Fallback for fresh installs without seeders run yet
            $yearId = DB::table('academic_years')->insertGetId([
                'year_label' => '2025/2026',
                'start_date' => '2025-09-01',
                'end_date' => '2026-06-30',
                'is_current' => true,
                'selection_open' => true,
            ]);
        }

        // --- 1. Student Track Preferences ---
        Schema::table('student_track_preferences', function (Blueprint $table) {
            $table->unsignedBigInteger('year_id')->nullable()->after('user_id');
            $table->foreign('year_id')->references('year_id')->on('academic_years')->onDelete('cascade');
        });

        // Backfill existing rows
        DB::table('student_track_preferences')->update(['year_id' => $yearId]);

        Schema::table('student_track_preferences', function (Blueprint $table) {
            // Drop old unique constraint
            $table->dropUnique('user_track_status_unique');

            // Make column non-nullable now that it's filled
            $table->unsignedBigInteger('year_id')->nullable(false)->change();

            // Add new unique constraint including year_id
            $table->unique(['user_id', 'track_id', 'status', 'year_id'], 'user_track_status_year_unique');

            // Drop old rank unique constraint
            $table->dropUnique('user_status_rank_unique');
            // Add new rank unique constraint including year_id
            $table->unique(['user_id', 'status', 'preference_rank', 'year_id'], 'user_status_rank_year_unique');
        });

        // --- 2. Student Module Preferences ---
        Schema::table('student_module_preferences', function (Blueprint $table) {
            $table->unsignedBigInteger('year_id')->nullable()->after('user_id');
            $table->foreign('year_id')->references('year_id')->on('academic_years')->onDelete('cascade');
        });

        // Backfill existing rows
        DB::table('student_module_preferences')->update(['year_id' => $yearId]);

        Schema::table('student_module_preferences', function (Blueprint $table) {
            // Drop old unique constraint
            $table->dropUnique('user_track_module_status_unique');

            // Make column non-nullable
            $table->unsignedBigInteger('year_id')->nullable(false)->change();

            // Add new unique constraint including year_id
            // user_id, track_id, module_id, status, year_id
            $table->unique(['user_id', 'track_id', 'module_id', 'status', 'year_id'], 'user_mod_pref_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // 1. Revert Track Preferences
        Schema::table('student_track_preferences', function (Blueprint $table) {
            $table->dropUnique('user_track_status_year_unique');
            $table->dropForeign(['year_id']);
            $table->dropColumn('year_id');
            // Restore old unique
            $table->unique(['user_id', 'track_id', 'status'], 'user_track_status_unique');

            $table->dropUnique('user_status_rank_year_unique');
            $table->unique(['user_id', 'status', 'preference_rank'], 'user_status_rank_unique');
        });

        // 2. Revert Module Preferences
        Schema::table('student_module_preferences', function (Blueprint $table) {
            $table->dropUnique('user_mod_pref_unique');
            $table->dropForeign(['year_id']);
            $table->dropColumn('year_id');
            // Restore old unique
            $table->unique(['user_id', 'track_id', 'module_id', 'status'], 'user_track_module_status_unique');
        });
    }
};
