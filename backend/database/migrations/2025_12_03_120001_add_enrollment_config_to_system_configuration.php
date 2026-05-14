<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Insert enrollment configuration keys
        DB::table('system_configuration')->insertOrIgnore([
            [
                'config_key' => 'enrollment_status',
                'config_value' => 'closed',
                'description' => 'Current enrollment status: open or closed',
            ],
            [
                'config_key' => 'enrollment_closed_at',
                'config_value' => null,
                'description' => 'Timestamp when enrollment was closed (null if open)',
            ],
            [
                'config_key' => 'enrollment_deadline',
                'config_value' => null,
                'description' => 'Automatic enrollment closure date (null if no auto-close)',
            ],
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::table('system_configuration')
            ->whereIn('config_key', ['enrollment_status', 'enrollment_closed_at', 'enrollment_deadline'])
            ->delete();
    }
};
