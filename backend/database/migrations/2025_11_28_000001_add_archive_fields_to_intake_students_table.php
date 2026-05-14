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
        Schema::table('intake_students', function (Blueprint $table) {
            $table->text('inactive_reason')->nullable()->after('is_active');
            $table->timestamp('inactive_at')->nullable()->after('inactive_reason');
            $table->timestamp('archived_at')->nullable()->after('inactive_at');

            $table->index('archived_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('intake_students', function (Blueprint $table) {
            $table->dropIndex(['archived_at']);
            $table->dropColumn(['inactive_reason', 'inactive_at', 'archived_at']);
        });
    }
};
