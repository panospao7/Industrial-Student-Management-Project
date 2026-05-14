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
        Schema::create('track_modules', function (Blueprint $table) {
            $table->id('track_module_id');
            $table->unsignedBigInteger('track_id');
            $table->unsignedBigInteger('module_id');
            $table->unsignedBigInteger('module_type_id');
            $table->integer('selection_group')->nullable();
            $table->integer('display_order')->nullable();

            $table->unique(['track_id', 'module_id']);
            $table->index('track_id');
            $table->index('module_id');

            $table->foreign('track_id')->references('track_id')->on('tracks')->onDelete('cascade');
            $table->foreign('module_id')->references('module_id')->on('modules')->onDelete('cascade');
            $table->foreign('module_type_id')->references('type_id')->on('module_types');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('track_modules');
    }
};
