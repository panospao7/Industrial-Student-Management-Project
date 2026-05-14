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
        Schema::create('activity_logs', function (Blueprint $table) {
            $table->id('log_id');
            $table->string('loggable_type', 125); // 'student', 'track', 'module', etc.
            $table->string('loggable_id', 50); // ULID or integer ID depending on entity type
            $table->ulid('performed_by')->nullable(); // Admin who performed the action (nullable for system actions)
            $table->string('action'); // e.g., 'created', 'updated', 'deleted', 'published', 'activated', etc.
            $table->text('description')->nullable(); // Human-readable description
            $table->json('metadata')->nullable(); // Additional data (e.g., old values, new values, affected entities)
            $table->timestamps();

            $table->index(['loggable_type', 'loggable_id']);
            $table->index('action');
            $table->index('performed_by');
            $table->index('created_at');

            // Foreign key for performed_by (admin user)
            $table->foreign('performed_by')->references('user_id')->on('users')->onDelete('set null');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('activity_logs');
    }
};
