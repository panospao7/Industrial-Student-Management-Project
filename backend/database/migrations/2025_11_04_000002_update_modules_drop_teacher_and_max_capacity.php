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
        Schema::table('modules', function (Blueprint $table) {
            if (Schema::hasColumn('modules', 'assigned_teacher_id')) {
                try {
                    $table->dropForeign(['assigned_teacher_id']);
                } catch (\Throwable $e) {
                    // ignore if FK name differs
                }
            }
        });

        Schema::table('modules', function (Blueprint $table) {
            if (Schema::hasColumn('modules', 'assigned_teacher_id')) {
                $table->dropColumn('assigned_teacher_id');
            }
            if (Schema::hasColumn('modules', 'max_capacity')) {
                $table->dropColumn('max_capacity');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('modules', function (Blueprint $table) {
            if (! Schema::hasColumn('modules', 'assigned_teacher_id')) {
                $table->ulid('assigned_teacher_id')->nullable();
            }
            if (! Schema::hasColumn('modules', 'max_capacity')) {
                $table->integer('max_capacity')->default(25);
            }
        });
    }
};
