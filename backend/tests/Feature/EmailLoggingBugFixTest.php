<?php

namespace Tests\Feature;

use App\Mail\GenericTemplateMail;
use App\Models\EmailLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class EmailLoggingBugFixTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Test that GenericTemplateMail logs exactly once when sent.
     * Verifies the fix for CRIT-08: previously the sent() callback was dead code
     * in Laravel 10, meaning emails sent outside EmailController were never logged.
     * Now the send() override handles logging automatically.
     */
    public function test_generic_template_mail_logs_email_on_send(): void
    {
        // Use the array mail driver so emails "send" but go nowhere
        config(['mail.default' => 'array']);

        $mail = new GenericTemplateMail(
            'Test Subject',
            '<p>Test Body</p>',
            'John Doe',
            'john@example.com',
            'form_opened'
        );

        Mail::to('john@example.com')->send($mail);

        // Verify exactly ONE log entry was created (not zero, not two)
        $logs = EmailLog::where('recipient_email', 'john@example.com')->get();
        $this->assertCount(1, $logs, 'Email should be logged exactly once');

        $log = $logs->first();
        $this->assertEquals('Test Subject', $log->subject);
        $this->assertEquals('<p>Test Body</p>', $log->body);
        $this->assertEquals('John Doe', $log->recipient_name);
        $this->assertEquals('form_opened', $log->template_key);
        $this->assertEquals('sent', $log->status);
        $this->assertNull($log->sent_by);
    }

    /**
     * Test that sentBy is recorded when set on the mailable.
     */
    public function test_generic_template_mail_logs_sent_by_when_set(): void
    {
        config(['mail.default' => 'array']);

        $admin = User::factory()->create(['role' => 'ADMIN']);

        $mail = new GenericTemplateMail(
            'Admin Notification',
            '<p>Hello</p>',
            'Jane Doe',
            'jane@example.com',
            'custom'
        );
        $mail->setSentBy($admin->user_id);

        Mail::to('jane@example.com')->send($mail);

        $log = EmailLog::where('recipient_email', 'jane@example.com')->first();
        $this->assertNotNull($log);
        $this->assertEquals($admin->user_id, $log->sent_by);
    }

    /**
     * Test that sending multiple emails creates one log per email (no double logging).
     */
    public function test_multiple_emails_each_logged_once(): void
    {
        config(['mail.default' => 'array']);

        $recipients = ['a@example.com', 'b@example.com', 'c@example.com'];

        foreach ($recipients as $email) {
            $mail = new GenericTemplateMail(
                'Bulk Email',
                '<p>Content</p>',
                'Recipient',
                $email,
                'custom'
            );
            Mail::to($email)->send($mail);
        }

        // Each recipient should have exactly one log
        foreach ($recipients as $email) {
            $count = EmailLog::where('recipient_email', $email)->count();
            $this->assertEquals(1, $count, "Email to {$email} should be logged exactly once");
        }

        // Total should be exactly 3
        $this->assertEquals(3, EmailLog::count(), 'Total email logs should be 3');
    }

    /**
     * Test that the setSentBy method returns the mailable for fluent chaining.
     */
    public function test_set_sent_by_returns_mailable_for_chaining(): void
    {
        $mail = new GenericTemplateMail(
            'Subject',
            'Body',
            'Name',
            'email@example.com'
        );

        $result = $mail->setSentBy('some-user-id');
        $this->assertSame($mail, $result);
        $this->assertEquals('some-user-id', $mail->sentBy);
    }
}
