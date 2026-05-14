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
        Schema::create('student_notes', function (Blueprint $table) {
            $table->id('note_id');
            $table->ulid('user_id'); // Student user_id
            $table->ulid('created_by'); // Admin who created the note
            $table->text('note');
            $table->boolean('is_important')->default(false);
            $table->timestamps();

            $table->index('user_id');
            $table->index('created_by');
            $table->index('is_important');
            $table->index('created_at');

            $table->foreign('user_id')->references('user_id')->on('users')->onDelete('cascade');
            $table->foreign('created_by')->references('user_id')->on('users')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('student_notes');
    }
};
