<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * Fix: The original migration created `user_track_status_rank_unique` constraint
     * without year_id. When year_id was added, this old constraint wasn't dropped,
     * causing duplicate key errors when students have preferences across different years.
     */
    public function up(): void
    {
        Schema::table('student_module_preferences', function (Blueprint $table) {
            // Drop the old constraint that doesn't include year_id
            // This constraint prevents same user+track+status+rank even across different years
            try {
                $table->dropUnique('user_track_status_rank_unique');
            } catch (\Exception $e) {
                // Constraint might not exist in some environments, continue
            }
        });

        // Add new year-scoped rank constraint
        Schema::table('student_module_preferences', function (Blueprint $table) {
            // Ensure preference ranks are unique within a track for a user per status AND year
            $table->unique(
                ['user_id', 'track_id', 'status', 'preference_rank', 'year_id'],
                'user_track_status_rank_year_unique'
            );
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('student_module_preferences', function (Blueprint $table) {
            $table->dropUnique('user_track_status_rank_year_unique');

            // Restore old constraint (without year_id)
            $table->unique(
                ['user_id', 'track_id', 'status', 'preference_rank'],
                'user_track_status_rank_unique'
            );
        });
    }
};
