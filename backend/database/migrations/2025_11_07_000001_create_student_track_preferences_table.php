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
        Schema::create('student_track_preferences', function (Blueprint $table) {
            $table->id('preference_id');
            $table->ulid('user_id');
            $table->unsignedBigInteger('track_id');
            $table->integer('preference_rank')->comment('1 = first choice, 2 = second choice, etc.');
            $table->enum('status', ['draft', 'submitted'])->default('draft');
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();

            // Ensure a track appears only once per status for a user (and has one rank)
            $table->unique(['user_id', 'track_id', 'status'], 'user_track_status_unique');
            // Ensure preference ranks are unique per user per status (can't have two tracks with same rank)
            $table->unique(['user_id', 'status', 'preference_rank'], 'user_status_rank_unique');

            $table->index(['user_id', 'status']);
            $table->index(['track_id']);
            $table->index(['status', 'submitted_at']);

            $table->foreign('user_id')->references('user_id')->on('users')->onDelete('cascade');
            $table->foreign('track_id')->references('track_id')->on('tracks')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_track_preferences');
    }
};
