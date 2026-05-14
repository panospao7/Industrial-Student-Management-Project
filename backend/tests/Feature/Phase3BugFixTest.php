<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\Module;
use App\Models\Track;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

/**
 * Tests for the 6 confirmed Phase 3 (Full Backend Audit) bugs that were fixed.
 *
 * E9-1: EmailController getStudentsForEmail() submission_status subquery missing year_id
 * E9-2: EmailController getStudentsForEmail() track filter subquery missing year_id
 * E9-3: EmailController getStudentsForEmail() module filter subquery missing year_id
 * E16-1: AdminManagementController destroy() logged old role AFTER update (always showed "Demoted STUDENT")
 * E18-1: StudentProfileController me() latestSubmission not filtered by year_id
 * E22-1: RouteServiceProvider rate limiter used $user->id (null) instead of $user->user_id
 */
class Phase3BugFixTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected $adminToken;

    protected $superAdminUser;

    protected $superAdminToken;

    protected $currentYear;

    protected $oldYear;

    protected function setUp(): void
    {
        parent::setUp();

        $this->currentYear = AcademicYear::where('is_current', true)->first();

        $this->oldYear = AcademicYear::create([
            'year_label' => '2030/2031',
            'start_date' => '2030-09-01',
            'end_date' => '2031-06-30',
            'is_current' => false,
        ]);

        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);
        $this->adminToken = $this->adminUser->createToken('test-token')->plainTextToken;

        $this->superAdminUser = User::factory()->create(['role' => 'SUPER_ADMIN']);
        $this->superAdminToken = $this->superAdminUser->createToken('test-token')->plainTextToken;
    }

    /**
     * Helper to create a student enrolled in a specific year.
     */
    private function createEnrolledStudent(string $email, $yearId, bool $isActive = true): User
    {
        $student = User::factory()->create([
            'role' => 'STUDENT',
            'email' => $email,
        ]);

        DB::table('intake_students')->insert([
            'year_id' => $yearId,
            'email' => $student->email,
            'email_canonical' => strtolower($student->email),
            'user_id' => $student->user_id,
            'is_active' => $isActive,
            'enrollment_completed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $student;
    }

    /**
     * Helper to create a track.
     */
    private function createTrack(string $name, string $code): Track
    {
        return Track::create([
            'track_name' => $name,
            'track_code' => $code,
        ]);
    }

    // ──────────────────────────────────────────────────────────────────
    // E9-1: getStudentsForEmail submission_status filter uses year_id
    // ──────────────────────────────────────────────────────────────────

    /**
     * When filtering by submission_status=submitted, only students who submitted
     * in the CURRENT year should be returned, not those who submitted in other years.
     */
    public function test_get_students_for_email_submission_status_filters_by_year(): void
    {
        // Student enrolled in current year with NO submission in current year
        $studentCurrent = $this->createEnrolledStudent('current@example.com', $this->currentYear->year_id);

        // Give this student a submission in the OLD year only
        $track = $this->createTrack('Track A', 'TA');
        DB::table('student_track_preferences')->insert([
            'user_id' => $studentCurrent->user_id,
            'track_id' => $track->track_id,
            'year_id' => $this->oldYear->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Query for submitted students — should NOT find this student
        // because they only submitted in the old year
        $response = $this->withHeaders([
            'Authorization' => "Bearer {$this->adminToken}",
        ])->getJson('/api/admin/emails/students?submission_status=submitted');

        $response->assertOk();
        $userIds = collect($response->json())->pluck('user_id')->toArray();
        $this->assertNotContains($studentCurrent->user_id, $userIds,
            'Student who only submitted in old year should NOT appear when filtering by submitted status');
    }

    /**
     * When filtering by submission_status=not_submitted, students with submissions
     * only in other years should still show as not_submitted for the current year.
     */
    public function test_get_students_for_email_not_submitted_filters_by_year(): void
    {
        $studentCurrent = $this->createEnrolledStudent('notsub@example.com', $this->currentYear->year_id);

        $track = $this->createTrack('Track B', 'TB');
        // Submission exists but only in old year
        DB::table('student_track_preferences')->insert([
            'user_id' => $studentCurrent->user_id,
            'track_id' => $track->track_id,
            'year_id' => $this->oldYear->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$this->adminToken}",
        ])->getJson('/api/admin/emails/students?submission_status=not_submitted');

        $response->assertOk();
        $userIds = collect($response->json())->pluck('user_id')->toArray();
        $this->assertContains($studentCurrent->user_id, $userIds,
            'Student with submission only in old year should appear as not_submitted in current year');
    }

    // ──────────────────────────────────────────────────────────────────
    // E9-2: getStudentsForEmail track filter uses year_id
    // ──────────────────────────────────────────────────────────────────

    /**
     * When filtering by track_id, only students who selected that track in the
     * CURRENT year should be returned, not from other years.
     */
    public function test_get_students_for_email_track_filter_uses_year_id(): void
    {
        $studentCurrent = $this->createEnrolledStudent('trackfilter@example.com', $this->currentYear->year_id);
        $track = $this->createTrack('Track C', 'TC');

        // Student selected this track but only in the OLD year
        DB::table('student_track_preferences')->insert([
            'user_id' => $studentCurrent->user_id,
            'track_id' => $track->track_id,
            'year_id' => $this->oldYear->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$this->adminToken}",
        ])->getJson("/api/admin/emails/students?track_id={$track->track_id}");

        $response->assertOk();
        $userIds = collect($response->json())->pluck('user_id')->toArray();
        $this->assertNotContains($studentCurrent->user_id, $userIds,
            'Student who selected track only in old year should NOT appear when filtering by track');
    }

    /**
     * Track filter should return students who selected the track in the CURRENT year.
     */
    public function test_get_students_for_email_track_filter_returns_current_year_students(): void
    {
        $studentCurrent = $this->createEnrolledStudent('trackyes@example.com', $this->currentYear->year_id);
        $track = $this->createTrack('Track D', 'TD');

        // Student selected this track in the CURRENT year
        DB::table('student_track_preferences')->insert([
            'user_id' => $studentCurrent->user_id,
            'track_id' => $track->track_id,
            'year_id' => $this->currentYear->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$this->adminToken}",
        ])->getJson("/api/admin/emails/students?track_id={$track->track_id}");

        $response->assertOk();
        $userIds = collect($response->json())->pluck('user_id')->toArray();
        $this->assertContains($studentCurrent->user_id, $userIds,
            'Student who selected track in current year SHOULD appear');
    }

    // ──────────────────────────────────────────────────────────────────
    // E9-3: getStudentsForEmail module filter uses year_id
    // ──────────────────────────────────────────────────────────────────

    /**
     * When filtering by module_id, only students who selected that module in the
     * CURRENT year should be returned, not from other years.
     */
    public function test_get_students_for_email_module_filter_uses_year_id(): void
    {
        $studentCurrent = $this->createEnrolledStudent('modfilter@example.com', $this->currentYear->year_id);
        $track = $this->createTrack('Track E', 'TE');
        $module = Module::factory()->create();

        // Student selected this module but only in the OLD year
        DB::table('student_module_preferences')->insert([
            'user_id' => $studentCurrent->user_id,
            'track_id' => $track->track_id,
            'module_id' => $module->module_id,
            'year_id' => $this->oldYear->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'category' => 'mandatory',
            'submitted_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$this->adminToken}",
        ])->getJson("/api/admin/emails/students?module_id={$module->module_id}");

        $response->assertOk();
        $userIds = collect($response->json())->pluck('user_id')->toArray();
        $this->assertNotContains($studentCurrent->user_id, $userIds,
            'Student who selected module only in old year should NOT appear when filtering by module');
    }

    /**
     * Module filter should return students who selected the module in the CURRENT year.
     */
    public function test_get_students_for_email_module_filter_returns_current_year_students(): void
    {
        $studentCurrent = $this->createEnrolledStudent('modyes@example.com', $this->currentYear->year_id);
        $track = $this->createTrack('Track F', 'TF');
        $module = Module::factory()->create();

        // Student selected this module in the CURRENT year
        DB::table('student_module_preferences')->insert([
            'user_id' => $studentCurrent->user_id,
            'track_id' => $track->track_id,
            'module_id' => $module->module_id,
            'year_id' => $this->currentYear->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'category' => 'mandatory',
            'submitted_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$this->adminToken}",
        ])->getJson("/api/admin/emails/students?module_id={$module->module_id}");

        $response->assertOk();
        $userIds = collect($response->json())->pluck('user_id')->toArray();
        $this->assertContains($studentCurrent->user_id, $userIds,
            'Student who selected module in current year SHOULD appear');
    }

    // ──────────────────────────────────────────────────────────────────
    // E16-1: AdminManagement destroy() logs correct old role
    // ──────────────────────────────────────────────────────────────────

    /**
     * When demoting an ADMIN to STUDENT, the log message should show the original role (ADMIN),
     * not "STUDENT" (which would happen if the role was captured after the update).
     */
    public function test_admin_demotion_logs_correct_old_role(): void
    {
        // Create a second admin to demote (so there's still at least 1 admin left)
        $adminToDemote = User::factory()->create(['role' => 'ADMIN']);

        Log::shouldReceive('info')
            ->once()
            ->withArgs(function ($message, $context) use ($adminToDemote) {
                return str_contains($message, 'Demoted ADMIN')
                    && $context['email'] === $adminToDemote->email;
            });

        // Allow other log calls
        Log::shouldReceive('info')->andReturnNull();

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$this->superAdminToken}",
        ])->deleteJson("/api/admin/system-admins/{$adminToDemote->user_id}");

        $response->assertOk();
        $response->assertJson(['success' => true]);

        // Verify the user was actually demoted
        $this->assertEquals('STUDENT', $adminToDemote->fresh()->role);
    }

    /**
     * When demoting a STAFF to STUDENT, the log message should show "STAFF" not "STUDENT".
     */
    public function test_staff_demotion_logs_correct_old_role(): void
    {
        $staffToDemote = User::factory()->create(['role' => 'STAFF']);

        Log::shouldReceive('info')
            ->once()
            ->withArgs(function ($message, $context) use ($staffToDemote) {
                return str_contains($message, 'Demoted STAFF')
                    && $context['email'] === $staffToDemote->email;
            });

        Log::shouldReceive('info')->andReturnNull();

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$this->superAdminToken}",
        ])->deleteJson("/api/admin/system-admins/{$staffToDemote->user_id}");

        $response->assertOk();
        $response->assertJson(['success' => true]);
        $this->assertEquals('STUDENT', $staffToDemote->fresh()->role);
    }

    // ──────────────────────────────────────────────────────────────────
    // E18-1: StudentProfile me() scopes latestSubmission by year_id
    // ──────────────────────────────────────────────────────────────────

    /**
     * The student/me endpoint should return the latest submission date from the
     * CURRENT academic year only, not from any year.
     */
    public function test_student_me_returns_current_year_submission_only(): void
    {
        $student = $this->createEnrolledStudent('metest@example.com', $this->currentYear->year_id);
        $studentToken = $student->createToken('test-token')->plainTextToken;
        $track = $this->createTrack('Track G', 'TG');

        // Old year submission (should be ignored)
        $oldDate = now()->subYear();
        DB::table('student_track_preferences')->insert([
            'user_id' => $student->user_id,
            'track_id' => $track->track_id,
            'year_id' => $this->oldYear->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => $oldDate,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$studentToken}",
        ])->getJson('/api/student/me');

        $response->assertOk();
        // Should be null because there's no submission in the CURRENT year
        $this->assertNull($response->json('data.last_submitted_at'),
            'last_submitted_at should be null when no submission exists in current year');
    }

    /**
     * When student has a submission in the current year, it should be returned.
     */
    public function test_student_me_returns_submission_when_exists_in_current_year(): void
    {
        $student = $this->createEnrolledStudent('metest2@example.com', $this->currentYear->year_id);
        $studentToken = $student->createToken('test-token')->plainTextToken;
        $track = $this->createTrack('Track H', 'TH');

        // Current year submission
        $currentDate = now();
        DB::table('student_track_preferences')->insert([
            'user_id' => $student->user_id,
            'track_id' => $track->track_id,
            'year_id' => $this->currentYear->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => $currentDate,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $response = $this->withHeaders([
            'Authorization' => "Bearer {$studentToken}",
        ])->getJson('/api/student/me');

        $response->assertOk();
        $this->assertNotNull($response->json('data.last_submitted_at'),
            'last_submitted_at should NOT be null when submission exists in current year');
    }

    // ──────────────────────────────────────────────────────────────────
    // E22-1: RouteServiceProvider rate limiter uses user_id
    // ──────────────────────────────────────────────────────────────────

    /**
     * Verify that the rate limiter resolves to a per-user key (not null/IP-only)
     * when a user is authenticated. This tests the fix where $user->id was null
     * because the User model uses user_id as primary key.
     */
    public function test_rate_limiter_uses_user_id_not_null(): void
    {
        // Resolve the rate limiter closure from the container
        $limiter = app(\Illuminate\Cache\RateLimiting\Limit::class);

        // Simulate an authenticated request
        $user = User::factory()->create();
        $request = \Illuminate\Http\Request::create('/api/test', 'GET');
        $request->setUserResolver(fn () => $user);

        // Invoke the 'api' rate limiter
        $rateLimiter = app(\Illuminate\Support\Facades\RateLimiter::class);
        $limit = \Illuminate\Support\Facades\RateLimiter::limiter('api');

        // The limiter is a closure — call it with the request
        $result = $limit($request);

        // The result should be a Limit instance with a key containing the user_id (not null/IP fallback)
        $this->assertInstanceOf(\Illuminate\Cache\RateLimiting\Limit::class, $result);

        // Use reflection to get the key from the Limit instance
        $reflection = new \ReflectionClass($result);
        $keyProperty = $reflection->getProperty('key');
        $keyProperty->setAccessible(true);
        $key = $keyProperty->getValue($result);

        $this->assertEquals($user->user_id, $key,
            'Rate limiter should use user_id as key, not null or IP');
    }
}
