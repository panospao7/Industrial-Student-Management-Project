<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Add STAFF and SUPER_ADMIN roles for RBAC.
     * Existing ADMIN users remain ADMIN.
     */
    public function up(): void
    {
        DB::statement("ALTER TABLE `users` MODIFY `role` ENUM('STUDENT','STAFF','ADMIN','SUPER_ADMIN') NOT NULL");
    }

    /**
     * Reverse the migration.
     */
    public function down(): void
    {
        // Demote STAFF and SUPER_ADMIN to STUDENT before reverting enum
        DB::table('users')
            ->whereIn('role', ['STAFF', 'SUPER_ADMIN'])
            ->update(['role' => 'STUDENT']);

        DB::statement("ALTER TABLE `users` MODIFY `role` ENUM('STUDENT','ADMIN') NOT NULL");
    }
};
