<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Migrate existing student_activity_logs data to activity_logs
        if (Schema::hasTable('student_activity_logs')) {
            $studentLogs = DB::table('student_activity_logs')->get();

            foreach ($studentLogs as $log) {
                DB::table('activity_logs')->insert([
                    'loggable_type' => 'student',
                    'loggable_id' => $log->user_id,
                    'performed_by' => $log->performed_by,
                    'action' => $log->action,
                    'description' => $log->description,
                    'metadata' => $log->metadata,
                    'created_at' => $log->created_at,
                    'updated_at' => $log->updated_at,
                ]);
            }
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Remove migrated student logs (we'll keep the original table for now)
        DB::table('activity_logs')
            ->where('loggable_type', 'student')
            ->delete();
    }
};
