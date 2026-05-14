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
            $table->boolean('is_partial_enrollment')->default(false)->after('is_active');
            $table->text('admin_notes')->nullable()->after('is_partial_enrollment');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('intake_students', function (Blueprint $table) {
            $table->dropColumn(['is_partial_enrollment', 'admin_notes']);
        });
    }
};
