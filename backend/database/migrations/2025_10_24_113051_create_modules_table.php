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
        Schema::create('modules', function (Blueprint $table) {
            $table->id('module_id');
            $table->string('module_code', 20)->unique();
            $table->string('module_name', 255);
            $table->text('description')->nullable();
            $table->integer('credits')->default(15);
            $table->enum('semester', ['SEMESTER_1', 'SEMESTER_2', 'FULL_YEAR', 'FLEXIBLE'])->default('FLEXIBLE');
            $table->integer('min_capacity')->default(5);
            $table->integer('max_capacity')->default(25);
            $table->ulid('assigned_teacher_id')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->useCurrent();

            $table->index('module_code');
            $table->index('semester');
            $table->foreign('assigned_teacher_id')->references('user_id')->on('users')->onDelete('set null');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('modules');
    }
};
