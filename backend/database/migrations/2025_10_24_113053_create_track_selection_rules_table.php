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
        Schema::create('track_selection_rules', function (Blueprint $table) {
            $table->id('rule_id');
            $table->unsignedBigInteger('track_id');
            $table->integer('selection_group')->nullable();
            $table->integer('min_required')->default(0);
            $table->integer('max_allowed')->nullable();
            $table->string('rule_description', 255)->nullable();

            $table->index(['track_id', 'selection_group']);
            $table->foreign('track_id')->references('track_id')->on('tracks')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('track_selection_rules');
    }
};
