<?php

namespace Tests\Feature;

use App\Mail\GenericTemplateMail;
use App\Models\EmailLog;
use App\Models\EmailTemplate;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class EmailSystemTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected $studentUser;

    protected $currentYearId;

    protected function setUp(): void
    {
        parent::setUp();

        // Fake mail to prevent actual sending
        Mail::fake();

        // Create admin user using factory
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);

        // Create student user using raw DB
        $studentId = (string) Str::ulid();
        DB::table('users')->insert([
            'user_id' => $studentId,
            'first_name' => 'Test',
            'last_name' => 'Student',
            'email' => 'test.student@york.cityofyork.ac',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $this->studentUser = (object) [
            'user_id' => $studentId,
            'email' => 'test.student@york.cityofyork.ac',
            'name' => 'Test Student',
        ];

        // Ensure academic year exists
        $current = DB::table('academic_years')->where('is_current', true)->first();
        if (! $current) {
            $this->currentYearId = DB::table('academic_years')->insertGetId([
                'year_label' => '2025/2026',
                'start_date' => '2025-09-01',
                'end_date' => '2026-06-30',
                'is_current' => true,
                'selection_open' => true,
            ]);
        } else {
            $this->currentYearId = $current->year_id;
        }

        // Enroll student in academic year
        DB::table('intake_students')->insert([
            'user_id' => $studentId,
            'year_id' => $this->currentYearId,
            'email' => 'test.student@york.cityofyork.ac',
            'email_canonical' => 'test.student@york.cityofyork.ac',
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Create default email templates
        $this->seedEmailTemplates();
    }

    protected function seedEmailTemplates(): void
    {
        EmailTemplate::firstOrCreate(
            ['template_key' => 'form_opened'],
            [
                'name' => 'Form Opened Notification',
                'subject' => 'Track Selection Form is Now Open',
                'body' => '<p>Dear {{student_name}},</p><p>The track selection form is now open.</p>',
                'is_active' => true,
            ]
        );

        EmailTemplate::firstOrCreate(
            ['template_key' => 'form_closed'],
            [
                'name' => 'Form Closed Notification',
                'subject' => 'Track Selection Form is Now Closed',
                'body' => '<p>Dear {{student_name}},</p><p>The track selection form is now closed.</p>',
                'is_active' => true,
            ]
        );

        EmailTemplate::firstOrCreate(
            ['template_key' => 'submission_reset'],
            [
                'name' => 'Submission Reset Notification',
                'subject' => 'Your Submission Has Been Reset',
                'body' => '<p>Dear {{student_name}},</p><p>Your submission has been reset.</p>',
                'is_active' => true,
            ]
        );

        EmailTemplate::firstOrCreate(
            ['template_key' => 'custom'],
            [
                'name' => 'Custom Email',
                'subject' => 'Message from Track Selection Administration',
                'body' => '<p>{{custom_message}}</p>',
                'is_active' => true,
            ]
        );
    }

    // ==========================================
    // EMAIL TEMPLATE ENDPOINTS
    // ==========================================

    public function test_admin_can_get_email_templates()
    {
        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/emails/templates');

        $response->assertStatus(200)
            ->assertJsonStructure([
                '*' => ['id', 'template_key', 'name', 'subject', 'body', 'is_active'],
            ]);
    }

    public function test_admin_can_update_email_template()
    {
        $template = EmailTemplate::where('template_key', 'form_opened')->first();

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/emails/templates/{$template->id}", [
                'subject' => 'Updated Subject',
                'body' => '<p>Updated body content</p>',
                'is_active' => true,
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        $this->assertDatabaseHas('email_templates', [
            'id' => $template->id,
            'subject' => 'Updated Subject',
        ]);
    }

    public function test_update_template_validates_required_fields()
    {
        $template = EmailTemplate::where('template_key', 'form_opened')->first();

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/emails/templates/{$template->id}", [
                'subject' => '', // Empty subject
                'body' => '<p>Body</p>',
            ]);

        $response->assertStatus(422);
    }

    public function test_update_nonexistent_template_returns_404()
    {
        $response = $this->actingAs($this->adminUser)
            ->putJson('/api/admin/emails/templates/99999', [
                'subject' => 'Test',
                'body' => '<p>Test</p>',
            ]);

        $response->assertStatus(404);
    }

    // ==========================================
    // EMAIL LOGS ENDPOINTS
    // ==========================================

    public function test_admin_can_get_email_logs()
    {
        // Create some logs
        EmailLog::logEmail(
            recipientEmail: 'test@test.com',
            subject: 'Test Subject',
            body: 'Test Body',
            status: 'sent',
            templateKey: 'custom'
        );

        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/emails/logs');

        $response->assertStatus(200)
            ->assertJsonStructure([
                'data' => [
                    '*' => ['id', 'recipient_email', 'status', 'template_key', 'created_at'],
                ],
                'current_page',
                'total',
            ]);
    }

    public function test_email_logs_pagination_works()
    {
        // Create 20 logs
        for ($i = 0; $i < 20; $i++) {
            EmailLog::logEmail(
                recipientEmail: "test{$i}@test.com",
                subject: 'Test Subject',
                body: 'Test Body',
                status: 'sent'
            );
        }

        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/emails/logs?per_page=10');

        $response->assertStatus(200);
        $this->assertCount(10, $response->json('data'));
    }

    public function test_email_logs_can_filter_by_status()
    {
        EmailLog::logEmail(
            recipientEmail: 'sent@test.com',
            subject: 'Sent',
            body: 'Body',
            status: 'sent'
        );

        EmailLog::logEmail(
            recipientEmail: 'failed@test.com',
            subject: 'Failed',
            body: 'Body',
            status: 'failed',
            errorMessage: 'Some error'
        );

        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/emails/logs?status=failed');

        $response->assertStatus(200);
        $this->assertEquals(1, $response->json('total'));
        $this->assertEquals('failed@test.com', $response->json('data.0.recipient_email'));
    }

    // ==========================================
    // SEND BULK EMAILS
    // ==========================================

    public function test_admin_can_send_bulk_email()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/send-bulk', [
                'template_key' => 'custom',
                'student_ids' => [$this->studentUser->user_id],
                'custom_subject' => 'Test Bulk Email',
                'custom_body' => '<p>Hello {{student_name}}</p>',
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true])
            ->assertJsonStructure(['sent_count', 'failed_count']);

        Mail::assertSent(GenericTemplateMail::class);
    }

    public function test_bulk_email_requires_student_ids()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/send-bulk', [
                'template_key' => 'custom',
                'student_ids' => [], // Empty
                'custom_subject' => 'Test',
            ]);

        $response->assertStatus(422);
    }

    public function test_bulk_email_with_invalid_students_returns_error()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/send-bulk', [
                'template_key' => 'custom',
                'student_ids' => ['invalid_id_1', 'invalid_id_2'],
                'custom_subject' => 'Test',
            ]);

        $response->assertStatus(400)
            ->assertJson(['success' => false, 'message' => 'No valid students found']);
    }

    public function test_bulk_email_with_nonexistent_template_returns_404()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/send-bulk', [
                'template_key' => 'nonexistent_template',
                'student_ids' => [$this->studentUser->user_id],
            ]);

        $response->assertStatus(404);
    }

    // ==========================================
    // PREVIEW EMAIL
    // ==========================================

    public function test_admin_can_preview_email()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/preview', [
                'template_key' => 'form_opened',
                'subject' => 'Hello {{student_name}}',
                'body' => '<p>Dear {{student_name}}, your email is {{student_email}}</p>',
            ]);

        $response->assertStatus(200)
            ->assertJsonStructure(['subject', 'body']);

        // Check placeholders are replaced with sample values
        $this->assertStringContainsString('John Doe', $response->json('subject'));
        $this->assertStringContainsString('john.doe@example.com', $response->json('body'));
    }

    // ==========================================
    // TEST EMAIL
    // ==========================================

    public function test_admin_can_send_test_email()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/send-test', [
                'template_key' => 'form_opened',
                'email' => 'admin@test.com',
            ]);

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        Mail::assertSent(GenericTemplateMail::class);
    }

    public function test_test_email_validates_email_format()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/send-test', [
                'template_key' => 'form_opened',
                'email' => 'not-a-valid-email',
            ]);

        $response->assertStatus(422);
    }

    // ==========================================
    // GET STUDENTS FOR EMAIL
    // ==========================================

    public function test_admin_can_get_students_for_email()
    {
        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/emails/students');

        $response->assertStatus(200)
            ->assertJsonStructure([
                '*' => ['user_id', 'email', 'name'],
            ]);
    }

    public function test_get_students_filters_by_active_status()
    {
        // Create inactive student
        $inactiveId = (string) Str::ulid();
        DB::table('users')->insert([
            'user_id' => $inactiveId,
            'first_name' => 'Inactive',
            'last_name' => 'Student',
            'email' => 'inactive@york.cityofyork.ac',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('intake_students')->insert([
            'user_id' => $inactiveId,
            'year_id' => $this->currentYearId,
            'email' => 'inactive@york.cityofyork.ac',
            'email_canonical' => 'inactive@york.cityofyork.ac',
            'is_active' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/emails/students?status=ACTIVE');

        $response->assertStatus(200);

        $emails = collect($response->json())->pluck('email')->toArray();
        $this->assertContains($this->studentUser->email, $emails);
        $this->assertNotContains('inactive@york.cityofyork.ac', $emails);
    }

    public function test_get_students_filters_by_inactive_status()
    {
        // Create inactive student
        $inactiveId = (string) Str::ulid();
        DB::table('users')->insert([
            'user_id' => $inactiveId,
            'first_name' => 'Inactive',
            'last_name' => 'Student2',
            'email' => 'inactive2@york.cityofyork.ac',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('intake_students')->insert([
            'user_id' => $inactiveId,
            'year_id' => $this->currentYearId,
            'email' => 'inactive2@york.cityofyork.ac',
            'email_canonical' => 'inactive2@york.cityofyork.ac',
            'is_active' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/emails/students?status=INACTIVE');

        $response->assertStatus(200);

        $emails = collect($response->json())->pluck('email')->toArray();
        $this->assertNotContains($this->studentUser->email, $emails);
        $this->assertContains('inactive2@york.cityofyork.ac', $emails);
    }

    public function test_get_students_supports_search()
    {
        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/emails/students?search='.urlencode('test.student'));

        $response->assertStatus(200);

        // Should find our test student
        $this->assertNotEmpty($response->json());
    }

    // ==========================================
    // EMAIL LOG MODEL TESTS
    // ==========================================

    public function test_email_log_model_stores_all_fields()
    {
        EmailLog::logEmail(
            recipientEmail: 'test@example.com',
            subject: 'Test Subject',
            body: '<p>Test Body</p>',
            status: 'sent',
            templateKey: 'form_opened',
            recipientName: 'Test User',
            sentBy: $this->adminUser->user_id
        );

        $this->assertDatabaseHas('email_logs', [
            'recipient_email' => 'test@example.com',
            'status' => 'sent',
            'template_key' => 'form_opened',
        ]);
    }

    public function test_email_log_handles_failed_status()
    {
        EmailLog::logEmail(
            recipientEmail: 'failed@example.com',
            subject: 'Failed Email',
            body: '<p>Body</p>',
            status: 'failed',
            errorMessage: 'SMTP connection failed'
        );

        $this->assertDatabaseHas('email_logs', [
            'recipient_email' => 'failed@example.com',
            'status' => 'failed',
            'error_message' => 'SMTP connection failed',
        ]);
    }

    // ==========================================
    // EMAIL TEMPLATE MODEL TESTS
    // ==========================================

    public function test_email_template_renders_placeholders()
    {
        $template = EmailTemplate::where('template_key', 'form_opened')->first();

        $rendered = $template->render([
            'student_name' => 'John Doe',
            'student_email' => 'john@example.com',
        ]);

        $this->assertStringContainsString('John Doe', $rendered['body']);
    }

    public function test_email_template_get_by_key()
    {
        $template = EmailTemplate::getByKey('form_opened');

        $this->assertNotNull($template);
        $this->assertEquals('form_opened', $template->template_key);
    }

    public function test_email_template_get_by_key_returns_null_for_invalid_key()
    {
        $template = EmailTemplate::getByKey('invalid_key');

        $this->assertNull($template);
    }

    // ==========================================
    // EDGE CASES
    // ==========================================

    public function test_bulk_email_handles_mixed_valid_invalid_students()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/send-bulk', [
                'template_key' => 'custom',
                'student_ids' => [
                    $this->studentUser->user_id,
                    'invalid_id_1', // Invalid
                ],
                'custom_subject' => 'Test',
            ]);

        // Should succeed with partial sends
        $response->assertStatus(200);
        $this->assertEquals(1, $response->json('sent_count'));
    }

    public function test_template_with_missing_placeholders_still_renders()
    {
        $template = EmailTemplate::where('template_key', 'form_opened')->first();

        // Render without providing all placeholders
        $rendered = $template->render([
            'student_name' => 'Jane Doe',
            // Missing 'student_email'
        ]);

        // Should still work, just with unreplaced placeholder
        $this->assertIsArray($rendered);
        $this->assertArrayHasKey('subject', $rendered);
        $this->assertArrayHasKey('body', $rendered);
    }

    public function test_email_send_with_very_long_body()
    {
        $longBody = str_repeat('<p>This is a very long email body. </p>', 1000);

        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/send-bulk', [
                'template_key' => 'custom',
                'student_ids' => [$this->studentUser->user_id],
                'custom_subject' => 'Long Email',
                'custom_body' => $longBody,
            ]);

        $response->assertStatus(200);
    }

    public function test_email_with_special_characters_in_subject()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/emails/send-bulk', [
                'template_key' => 'custom',
                'student_ids' => [$this->studentUser->user_id],
                'custom_subject' => 'Test & Special <Characters> "Quotes"',
                'custom_body' => '<p>Body</p>',
            ]);

        $response->assertStatus(200);
    }

    /**
     * Email routes are inside the adminArea middleware group which requires auth:sanctum.
     */
    public function test_unauthenticated_user_cannot_access_email_endpoints()
    {
        // No auth token — should be rejected
        $this->getJson('/api/admin/emails/templates')->assertStatus(401);
        $this->getJson('/api/admin/emails/logs')->assertStatus(401);
        $this->postJson('/api/admin/emails/send-bulk', [])->assertStatus(401);
        $this->postJson('/api/admin/emails/send-test', [])->assertStatus(401);
        $this->postJson('/api/admin/emails/preview', [])->assertStatus(401);
        $this->getJson('/api/admin/emails/students')->assertStatus(401);
    }

    /**
     * Email routes are inside the adminArea middleware group which requires ADMIN or STAFF role.
     */
    public function test_student_cannot_access_email_endpoints()
    {
        // Create a proper student User model with a token
        $student = User::factory()->create(['role' => 'STUDENT']);
        $token = $student->createToken('test-token')->plainTextToken;

        $this->withToken($token)->getJson('/api/admin/emails/templates')->assertStatus(403);
        $this->withToken($token)->getJson('/api/admin/emails/logs')->assertStatus(403);
        $this->withToken($token)->postJson('/api/admin/emails/send-bulk', [])->assertStatus(403);
        $this->withToken($token)->postJson('/api/admin/emails/send-test', [])->assertStatus(403);
        $this->withToken($token)->postJson('/api/admin/emails/preview', [])->assertStatus(403);
        $this->withToken($token)->getJson('/api/admin/emails/students')->assertStatus(403);
    }
}
