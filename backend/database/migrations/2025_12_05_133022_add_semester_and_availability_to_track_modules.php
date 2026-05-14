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
        Schema::table('track_modules', function (Blueprint $table) {
            $table->string('semester')->nullable()->after('module_type_id');
            $table->boolean('is_selectable')->default(false)->after('semester');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('track_modules', function (Blueprint $table) {
            $table->dropColumn(['semester', 'is_selectable']);
        });
    }
};
