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
        Schema::table('users', function (Blueprint $table) {
            // Drop foreign key on created_by if exists, then drop the column
            if (Schema::hasColumn('users', 'created_by')) {
                try {
                    $table->dropForeign(['created_by']);
                } catch (\Throwable $e) {
                    // ignore if FK name differs
                }
            }
        });

        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'created_by')) {
                $table->dropColumn('created_by');
            }
            if (Schema::hasColumn('users', 'status')) {
                $table->dropColumn('status');
            }
        });

        // Restrict role values to STUDENT and ADMIN; use raw SQL to avoid requiring doctrine/dbal
        DB::statement("ALTER TABLE `users` MODIFY `role` ENUM('STUDENT','ADMIN') NOT NULL");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Best effort to restore previous columns/types
        Schema::table('users', function (Blueprint $table) {
            if (! Schema::hasColumn('users', 'created_by')) {
                $table->ulid('created_by')->nullable();
            }
            if (! Schema::hasColumn('users', 'status')) {
                $table->enum('status', ['PENDING', 'ACTIVE', 'SUSPENDED'])->default('PENDING');
            }
        });

        // Restore broader enum
        DB::statement("ALTER TABLE `users` MODIFY `role` ENUM('STUDENT','TEACHER','ADMIN') NOT NULL");

        // Recreate FK if column present
        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'created_by')) {
                $table->foreign('created_by')->references('user_id')->on('users')->onDelete('set null');
            }
        });
    }
};
