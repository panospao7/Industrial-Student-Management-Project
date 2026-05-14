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
        // Get current academic year for backfill
        $currentYearId = DB::table('academic_years')
            ->where('is_current', true)
            ->value('year_id');

        // Add year_id to notes table
        Schema::table('notes', function (Blueprint $table) {
            $table->unsignedBigInteger('year_id')->nullable()->after('notable_id');
            $table->foreign('year_id')->references('year_id')->on('academic_years')->onDelete('set null');
            $table->index('year_id');
        });

        // Add year_id to activity_logs table
        Schema::table('activity_logs', function (Blueprint $table) {
            $table->unsignedBigInteger('year_id')->nullable()->after('loggable_id');
            $table->foreign('year_id')->references('year_id')->on('academic_years')->onDelete('set null');
            $table->index('year_id');
        });

        // Backfill existing records with the current academic year
        if ($currentYearId) {
            DB::table('notes')->whereNull('year_id')->update(['year_id' => $currentYearId]);
            DB::table('activity_logs')->whereNull('year_id')->update(['year_id' => $currentYearId]);
        }

        // Also normalise any legacy full-class-name loggable_type values
        DB::table('activity_logs')
            ->where('loggable_type', 'App\\Models\\Track')
            ->update(['loggable_type' => 'track']);

        DB::table('activity_logs')
            ->where('loggable_type', 'App\\Models\\Module')
            ->update(['loggable_type' => 'module']);

        DB::table('activity_logs')
            ->where('loggable_type', 'App\\Models\\User')
            ->update(['loggable_type' => 'student']);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('notes', function (Blueprint $table) {
            $table->dropForeign(['year_id']);
            $table->dropIndex(['year_id']);
            $table->dropColumn('year_id');
        });

        Schema::table('activity_logs', function (Blueprint $table) {
            $table->dropForeign(['year_id']);
            $table->dropIndex(['year_id']);
            $table->dropColumn('year_id');
        });
    }
};
