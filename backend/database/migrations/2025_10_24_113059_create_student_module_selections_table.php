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
        Schema::create('student_module_selections', function (Blueprint $table) {
            $table->id('selection_id');
            $table->ulid('user_id');
            $table->unsignedBigInteger('module_id');
            $table->unsignedBigInteger('year_id');
            $table->timestamp('selected_at')->useCurrent();

            $table->unique(['user_id', 'module_id', 'year_id']);
            $table->index(['user_id', 'year_id']);
            $table->index(['module_id', 'year_id']);

            $table->foreign('user_id')->references('user_id')->on('users')->onDelete('cascade');
            $table->foreign('module_id')->references('module_id')->on('modules')->onDelete('cascade');
            $table->foreign('year_id')->references('year_id')->on('academic_years')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_module_selections');
    }
};
