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
        Schema::create('system_configuration', function (Blueprint $table) {
            $table->id('config_id');
            $table->string('config_key', 100)->unique();
            $table->text('config_value')->nullable();
            $table->text('description')->nullable();
            $table->ulid('updated_by')->nullable();
            $table->timestamp('updated_at')->useCurrent()->useCurrentOnUpdate();

            $table->index('config_key');
            $table->foreign('updated_by')->references('user_id')->on('users')->onDelete('set null');
        });

        // Insert default configurations
        DB::table('system_configuration')->insert([
            ['config_key' => 'allow_secondary_track', 'config_value' => 'true', 'description' => 'Allow students to select a backup/secondary track'],
            ['config_key' => 'max_tracks_per_student', 'config_value' => '2', 'description' => 'Maximum number of tracks a student can select'],
            ['config_key' => 'require_track_selection', 'config_value' => 'true', 'description' => 'Whether track selection is mandatory before module selection'],
            ['config_key' => 'selection_deadline', 'config_value' => '2025-12-31', 'description' => 'Deadline for module selection'],
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('system_configuration');
    }
};
