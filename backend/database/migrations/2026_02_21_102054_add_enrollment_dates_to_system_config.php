<?php

use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Insert new enrollment configuration keys
        DB::table('system_configuration')->insertOrIgnore([
            [
                'config_key' => 'enrollment_start_date',
                'config_value' => null,
                'description' => 'Automatic enrollment opening date (null if no auto-open)',
            ],
            [
                'config_key' => 'enrollment_status_updated_at',
                'config_value' => now()->toDateTimeString(),
                'description' => 'Timestamp when enrollment status was last updated (manual or auto)',
            ],
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('system_configuration')
            ->whereIn('config_key', ['enrollment_start_date', 'enrollment_status_updated_at'])
            ->delete();
    }
};
