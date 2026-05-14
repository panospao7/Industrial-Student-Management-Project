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
        Schema::create('student_module_preferences', function (Blueprint $table) {
            $table->id('preference_id');
            $table->ulid('user_id');
            $table->unsignedBigInteger('track_id');
            $table->unsignedBigInteger('module_id');
            $table->integer('preference_rank')->comment('Sequential rank within the track (1, 2, 3...)');
            $table->enum('category', ['mandatory', 'extra'])->comment('mandatory = satisfies requirement, extra = backup choice');
            $table->enum('status', ['draft', 'submitted'])->default('draft');
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();

            // Ensure one module per track per user per status
            $table->unique(['user_id', 'track_id', 'module_id', 'status'], 'user_track_module_status_unique');
            // Ensure preference ranks are unique within a track for a user per status
            $table->unique(['user_id', 'track_id', 'status', 'preference_rank'], 'user_track_status_rank_unique');

            $table->index(['user_id', 'track_id', 'status']);
            $table->index(['track_id', 'module_id']);
            $table->index(['status', 'submitted_at']);

            $table->foreign('user_id')->references('user_id')->on('users')->onDelete('cascade');
            $table->foreign('track_id')->references('track_id')->on('tracks')->onDelete('cascade');
            $table->foreign('module_id')->references('module_id')->on('modules')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_module_preferences');
    }
};
