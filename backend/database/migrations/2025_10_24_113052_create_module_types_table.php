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
        Schema::create('module_types', function (Blueprint $table) {
            $table->id('type_id');
            $table->string('type_name', 50)->unique();
            $table->text('description')->nullable();
        });

        // Insert default module types
        DB::table('module_types')->insert([
            ['type_name' => 'COMMON_ALL', 'description' => 'Mandatory for all students across all tracks'],
            ['type_name' => 'CORE', 'description' => 'Required module for a specific track'],
            ['type_name' => 'OPTIONAL', 'description' => 'Elective module for a specific track'],
            ['type_name' => 'REPLACEMENT_OPTIONAL', 'description' => 'Can replace another optional module'],
        ]);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('module_types');
    }
};
