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
        Schema::create('users', function (Blueprint $table) {
            $table->ulid('user_id')->primary();
            $table->string('email')->unique();
            $table->string('first_name', 100)->nullable();
            $table->string('last_name', 100)->nullable();
            $table->enum('role', ['STUDENT', 'TEACHER', 'ADMIN']);
            $table->enum('status', ['PENDING', 'ACTIVE', 'SUSPENDED'])->default('PENDING');
            $table->ulid('created_by')->nullable();
            $table->timestamps();
            $table->timestamp('last_login')->nullable();

            $table->index('email');
            $table->index('role');
            $table->index('status');

            $table->foreign('created_by')->references('user_id')->on('users')->onDelete('set null');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
