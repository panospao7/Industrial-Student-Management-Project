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
        Schema::create('student_activity_logs', function (Blueprint $table) {
            $table->id('log_id');
            $table->ulid('user_id'); // Student user_id
            $table->ulid('performed_by'); // Admin who performed the action
            $table->string('action'); // e.g., 'activated', 'deactivated', 'archived', 'reset', 'note_added', 'note_updated', 'note_deleted'
            $table->text('description')->nullable(); // Human-readable description
            $table->json('metadata')->nullable(); // Additional data (e.g., old values, new values)
            $table->timestamps();

            $table->index('user_id');
            $table->index('performed_by');
            $table->index('action');
            $table->index('created_at');

            $table->foreign('user_id')->references('user_id')->on('users')->onDelete('cascade');
            $table->foreign('performed_by')->references('user_id')->on('users')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_activity_logs');
    }
};
