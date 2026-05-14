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
        Schema::create('student_track_selections', function (Blueprint $table) {
            $table->id('selection_id');
            $table->ulid('user_id');
            $table->unsignedBigInteger('track_id');
            $table->unsignedBigInteger('year_id');
            $table->enum('priority', ['PRIMARY', 'SECONDARY']);
            $table->timestamp('selected_at')->useCurrent();

            $table->unique(['user_id', 'track_id', 'year_id']);
            $table->index(['user_id', 'year_id']);
            $table->index(['track_id', 'year_id']);

            $table->foreign('user_id')->references('user_id')->on('users')->onDelete('cascade');
            $table->foreign('track_id')->references('track_id')->on('tracks')->onDelete('cascade');
            $table->foreign('year_id')->references('year_id')->on('academic_years')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_track_selections');
    }
};
