<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('email_templates', function (Blueprint $table) {
            $table->id();
            $table->string('template_key')->unique(); // e.g., 'form_opened', 'form_closed'
            $table->string('name'); // Display name for admin UI
            $table->string('subject');
            $table->text('body'); // HTML content
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // Seed default templates
        DB::table('email_templates')->insert([
            [
                'template_key' => 'form_opened',
                'name' => 'Form Opened Notification',
                'subject' => 'Track Selection Form is Now Open',
                'body' => '<p>Dear {{student_name}},</p><p>The track selection form is now open. Please log in to submit your preferences.</p><p>Best regards,<br>Track Selection Team</p>',
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'template_key' => 'form_closed',
                'name' => 'Form Closed Notification',
                'subject' => 'Track Selection Form is Now Closed',
                'body' => '<p>Dear {{student_name}},</p><p>The track selection form has been closed. If you have not submitted your preferences, please contact the administration.</p><p>Best regards,<br>Track Selection Team</p>',
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'template_key' => 'submission_reset',
                'name' => 'Submission Reset Notification',
                'subject' => 'Your Track Selection Has Been Reset',
                'body' => '<p>Dear {{student_name}},</p><p>Your track selection submission has been reset to draft status. Please log in to review and resubmit your preferences.</p><p>Best regards,<br>Track Selection Team</p>',
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'template_key' => 'deadline_reminder',
                'name' => 'Deadline Reminder',
                'subject' => 'Reminder: Track Selection Deadline Approaching',
                'body' => '<p>Dear {{student_name}},</p><p>This is a reminder that the track selection deadline is approaching. Please ensure you submit your preferences before the deadline.</p><p>Best regards,<br>Track Selection Team</p>',
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'template_key' => 'custom',
                'name' => 'Custom Admin Message',
                'subject' => 'Message from Track Selection Administration',
                'body' => '<p>Dear {{student_name}},</p><p>{{custom_message}}</p><p>Best regards,<br>Track Selection Team</p>',
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('email_templates');
    }
};
