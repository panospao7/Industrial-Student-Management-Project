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
        Schema::create('intake_students', function (Blueprint $table) {
            $table->id('intake_id');
            $table->unsignedBigInteger('year_id');
            $table->string('email');
            $table->string('email_canonical'); // lowercased/trimmed for uniqueness
            $table->ulid('user_id')->nullable();
            $table->timestamp('invited_at')->nullable();
            $table->timestamp('first_login_at')->nullable();
            $table->timestamp('enrollment_completed_at')->nullable();
            $table->timestamps();

            $table->unique(['year_id', 'email_canonical']);
            $table->index('year_id');
            $table->index('user_id');

            $table->foreign('year_id')->references('year_id')->on('academic_years')->onDelete('cascade');
            $table->foreign('user_id')->references('user_id')->on('users')->onDelete('set null');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('intake_students');
    }
};
