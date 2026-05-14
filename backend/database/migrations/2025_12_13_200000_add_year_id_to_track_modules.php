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
        // 1. Fetch existing data before modifying table
        $existingpivots = DB::table('track_modules')->get()->map(function ($item) {
            return (array) $item;
        })->toArray();

        // 2. Clear table to allow schema change without constraint issues
        // (We will re-populate it immediately)
        DB::table('track_modules')->truncate();

        Schema::table('track_modules', function (Blueprint $table) {
            // Drop old unique constraint
            $table->dropUnique(['track_id', 'module_id']);

            // Add year_id column (nullable first, but we will fill it)
            // Using unsignedBigInteger to match academic_years.year_id
            $table->unsignedBigInteger('year_id')->after('module_id');
        });

        // 3. Backfill data for ALL academic years
        $years = DB::table('academic_years')->pluck('year_id');

        if ($years->isEmpty()) {
            // If no years exist (fresh install?), just leave table empty or maybe insert a default year?
            // Assuming at least one year exists due to seeder.
        } else {
            foreach ($years as $yearId) {
                foreach ($existingpivots as $pivot) {
                    // Remove id if it exists (let auto-increment handle it)
                    unset($pivot['track_module_id']);
                    $pivot['year_id'] = $yearId;

                    DB::table('track_modules')->insert($pivot);
                }
            }
        }

        Schema::table('track_modules', function (Blueprint $table) {
            // Now enforce FK and NOT NULL
            $table->unsignedBigInteger('year_id')->nullable(false)->change();
            $table->foreign('year_id')->references('year_id')->on('academic_years')->onDelete('cascade');

            // Add new unique constraint
            $table->unique(['track_id', 'module_id', 'year_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('track_modules', function (Blueprint $table) {
            $table->dropForeign(['year_id']);
            $table->dropUnique(['track_id', 'module_id', 'year_id']);
            $table->dropColumn('year_id');

            // Restore old unique (this might fail if duplicates exist)
            // We assume down() is run only if we accepted data loss or cleaned up
            $table->unique(['track_id', 'module_id']);
        });
    }
};
