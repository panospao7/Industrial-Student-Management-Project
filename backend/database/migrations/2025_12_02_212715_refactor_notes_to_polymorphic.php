<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // Check if student_notes table exists (it may have already been renamed to notes)
        if (! Schema::hasTable('student_notes')) {
            // If notes table already exists, migration was already run
            if (Schema::hasTable('notes')) {
                return;
            }
            throw new \Exception('Neither student_notes nor notes table exists. Please run create_student_notes_table migration first.');
        }

        // Add polymorphic columns first (before dropping foreign keys)
        // Use column existence checks to make migration idempotent
        Schema::table('student_notes', function (Blueprint $table) {
            if (! Schema::hasColumn('student_notes', 'notable_type')) {
                $table->string('notable_type')->nullable()->after('note_id'); // 'student', 'module', 'track', 'general'
            }
            if (! Schema::hasColumn('student_notes', 'notable_id')) {
                $table->string('notable_id')->nullable()->after('notable_type'); // ID of the entity (null for general)
            }

            // Add rich text and tags/categories support (after existing 'is_important' column)
            if (! Schema::hasColumn('student_notes', 'content')) {
                $table->text('content')->nullable()->after('is_important'); // Rich text content (HTML)
            }
            if (! Schema::hasColumn('student_notes', 'tags')) {
                $table->json('tags')->nullable()->after('content'); // Array of tags
            }
            if (! Schema::hasColumn('student_notes', 'category')) {
                $table->string('category')->nullable()->after('tags'); // Category name
            }
        });

        // Migrate existing data: all current notes are for students
        DB::table('student_notes')->update([
            'notable_type' => 'student',
            'notable_id' => DB::raw('CAST(user_id AS CHAR)'),
            'content' => DB::raw('note'), // Copy note to content
        ]);

        // Make columns non-nullable after migration (except notable_id for general notes)
        Schema::table('student_notes', function (Blueprint $table) {
            $table->string('notable_type')->nullable(false)->change();
            // notable_id can be null for general notes
            $table->text('content')->nullable(false)->change();
        });

        // Drop old note column (content replaces it)
        Schema::table('student_notes', function (Blueprint $table) {
            $table->dropColumn('note');
        });

        // Add indexes for polymorphic relationship and filtering
        Schema::table('student_notes', function (Blueprint $table) {
            $table->index(['notable_type', 'notable_id']);
            $table->index('category');
            // is_important and created_at indexes already exist from the original migration,
            // so we don't create them again to avoid duplicate key errors.
        });

        // Drop old foreign key and index
        Schema::table('student_notes', function (Blueprint $table) {
            $table->dropForeign(['user_id']);
            $table->dropIndex(['user_id']);
        });

        // Drop user_id column
        Schema::table('student_notes', function (Blueprint $table) {
            $table->dropColumn('user_id');
        });

        // Rename table to universal 'notes'
        Schema::rename('student_notes', 'notes');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Rename back to student_notes
        Schema::rename('notes', 'student_notes');

        // Add back note column (from content)
        Schema::table('student_notes', function (Blueprint $table) {
            $table->text('note')->after('content');
        });

        // Migrate content back to note
        DB::table('student_notes')->update(['note' => DB::raw('content')]);

        // Drop new columns
        Schema::table('student_notes', function (Blueprint $table) {
            $table->dropColumn(['content', 'tags', 'category']);
        });

        // Add back user_id column
        Schema::table('student_notes', function (Blueprint $table) {
            $table->ulid('user_id')->after('notable_id');
        });

        // Migrate data back (only student notes)
        DB::table('student_notes')
            ->where('notable_type', 'student')
            ->update(['user_id' => DB::raw('notable_id')]);

        // Drop polymorphic columns and indexes
        Schema::table('student_notes', function (Blueprint $table) {
            // Drop polymorphic index if it exists
            $sm = Schema::getConnection()->getDoctrineSchemaManager();
            $indexes = $sm->listTableIndexes('student_notes');

            if (isset($indexes['student_notes_notable_type_notable_id_index'])) {
                $table->dropIndex(['notable_type', 'notable_id']);
            }

            // Drop columns
            $table->dropColumn(['notable_type', 'notable_id']);

            // Restore foreign key
            $table->foreign('user_id')->references('user_id')->on('users')->onDelete('cascade');
            $table->index('user_id');
        });
    }
};
