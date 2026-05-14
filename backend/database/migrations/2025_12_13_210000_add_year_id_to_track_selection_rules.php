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
        // 1. Fetch existing data
        $existingRules = DB::table('track_selection_rules')->get()->map(function ($item) {
            return (array) $item;
        })->toArray();

        // 2. Clear table
        DB::table('track_selection_rules')->truncate();

        Schema::table('track_selection_rules', function (Blueprint $table) {
            $table->unsignedBigInteger('year_id')->after('track_id');
        });

        // 3. Backfill
        $years = DB::table('academic_years')->pluck('year_id');

        if ($years->count() > 0) {
            foreach ($years as $yearId) {
                foreach ($existingRules as $rule) {
                    unset($rule['rule_id']);
                    $rule['year_id'] = $yearId;
                    DB::table('track_selection_rules')->insert($rule);
                }
            }
        }

        Schema::table('track_selection_rules', function (Blueprint $table) {
            $table->unsignedBigInteger('year_id')->nullable(false)->change();
            $table->foreign('year_id')->references('year_id')->on('academic_years')->onDelete('cascade');

            // Add index/unique ?
            // Usually we limit 1 rule per group per track per year
            $table->unique(['track_id', 'selection_group', 'year_id'], 'tsr_track_group_year_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('track_selection_rules', function (Blueprint $table) {
            $table->dropForeign(['year_id']);
            $table->dropUnique('tsr_track_group_year_unique');
            $table->dropColumn('year_id');
        });
    }
};
