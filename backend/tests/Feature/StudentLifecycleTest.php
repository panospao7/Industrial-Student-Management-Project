<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class StudentLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Ensure current and previous academic years exist without duplicating seeded data
        $current = DB::table('academic_years')->where('is_current', true)->first();
        if (! $current) {
            $currentYearId = DB::table('academic_years')->insertGetId([
                'year_label' => '2025/2026',
                'start_date' => '2025-09-01',
                'end_date' => '2026-06-30',
                'is_current' => true,
                'selection_open' => true,
            ]);
        } else {
            $currentYearId = $current->year_id;
        }

        $previous = DB::table('academic_years')
            ->where('year_label', '2024/2025')
            ->first();

        if (! $previous) {
            $previousYearId = DB::table('academic_years')->insertGetId([
                'year_label' => '2024/2025',
                'start_date' => '2024-09-01',
                'end_date' => '2025-06-30',
                'is_current' => false,
                'selection_open' => false,
            ]);
        } else {
            $previousYearId = $previous->year_id;
        }

        // Store ids on properties for convenience
        $this->currentYearId = $currentYearId;
        $this->previousYearId = $previousYearId;

        // Create admin user and token for API authentication
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);
        $this->adminToken = $this->adminUser->createToken('test-token')->plainTextToken;
    }

    public function test_deactivate_and_reactivate_student_preserves_draft_preferences_and_reason()
    {
        $yearId = $this->currentYearId;
        $userId = (string) \Illuminate\Support\Str::ulid();

        // Use an existing track/module from seed data, or create minimal ones if missing
        $track = DB::table('tracks')->first();
        if (! $track) {
            $trackId = DB::table('tracks')->insertGetId([
                'track_name' => 'Test Track',
                'track_code' => 'TEST-TRACK',
                'description' => 'Test track for lifecycle tests',
                'color_hex' => '#000000',
                'is_general' => false,
                'is_active' => true,
            ]);
        } else {
            $trackId = $track->track_id;
        }

        $module = DB::table('modules')->first();
        if (! $module) {
            $moduleId = DB::table('modules')->insertGetId([
                'module_code' => 'TEST-101',
                'module_name' => 'Test Module',
                'description' => 'Test module for lifecycle tests',
                'credits' => 10,
                'semester' => 'FLEXIBLE',
                'min_capacity' => 5,
                'is_active' => true,
                'created_at' => now(),
            ]);
        } else {
            $moduleId = $module->module_id;
        }

        // Create user
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Lifecycle',
            'last_name' => 'Student',
            'email' => 'lifecycle@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Intake row (active & completed enrollment)
        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'email' => 'lifecycle@example.com',
            'email_canonical' => 'lifecycle@example.com',
            'is_active' => true,
            'enrollment_completed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Existing submitted preferences
        DB::table('student_track_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'track_id' => $trackId,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);

        DB::table('student_module_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'track_id' => $trackId,
            'module_id' => $moduleId,
            'preference_rank' => 1,
            'category' => 'mandatory',
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);

        // Deactivate with reason
        $reason = 'Deferred studies';
        $response = $this->withToken($this->adminToken)->patchJson("/api/students/{$userId}/toggle-active", [
            'reason' => $reason,
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'is_active' => false,
            ]);

        // Intake row should be inactive, with reason & timestamp set, and enrollment reset
        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'year_id' => $yearId,
            'is_active' => false,
            'inactive_reason' => $reason,
        ]);

        $intake = DB::table('intake_students')->where('user_id', $userId)->where('year_id', $yearId)->first();
        $this->assertNotNull($intake->inactive_at);
        $this->assertNull($intake->enrollment_completed_at);

        // Preferences should have been moved back to draft but not deleted
        $this->assertDatabaseHas('student_track_preferences', [
            'user_id' => $userId,
            'status' => 'draft',
        ]);

        $this->assertDatabaseHas('student_module_preferences', [
            'user_id' => $userId,
            'status' => 'draft',
        ]);

        // Reactivate (no reason)
        $response = $this->withToken($this->adminToken)->patchJson("/api/students/{$userId}/toggle-active");

        $response->assertStatus(200)
            ->assertJson([
                'is_active' => true,
            ]);

        // Intake row active again, reason cleared, but preferences still draft
        $intake = DB::table('intake_students')->where('user_id', $userId)->where('year_id', $yearId)->first();
        $this->assertTrue((bool) $intake->is_active);
        $this->assertNull($intake->inactive_reason);
        $this->assertNull($intake->inactive_at);

        $this->assertDatabaseHas('student_track_preferences', [
            'user_id' => $userId,
            'status' => 'draft',
        ]);

        $this->assertDatabaseHas('student_module_preferences', [
            'user_id' => $userId,
            'status' => 'draft',
        ]);
    }

    public function test_archive_and_restore_from_previous_year_with_warnings()
    {
        $currentYearId = $this->currentYearId;
        $previousYearId = $this->previousYearId;
        $userId = (string) \Illuminate\Support\Str::ulid();

        // Use a valid track/module ID to satisfy foreign keys
        $track = DB::table('tracks')->first();
        if (! $track) {
            $trackId = DB::table('tracks')->insertGetId([
                'track_name' => 'Archived Track',
                'track_code' => 'ARCH-TRACK',
                'description' => 'Track for archive tests',
                'color_hex' => '#111111',
                'is_general' => false,
                'is_active' => true,
            ]);
        } else {
            $trackId = $track->track_id;
        }

        $module = DB::table('modules')->first();
        if (! $module) {
            $moduleId = DB::table('modules')->insertGetId([
                'module_code' => 'ARCH-101',
                'module_name' => 'Archived Module',
                'description' => 'Module for archive tests',
                'credits' => 10,
                'semester' => 'FLEXIBLE',
                'min_capacity' => 5,
                'is_active' => true,
                'created_at' => now(),
            ]);
        } else {
            $moduleId = $module->module_id;
        }

        // User and previous-year intake (archived less than 2 years ago)
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Archived',
            'last_name' => 'Student',
            'email' => 'archived@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $previousYearId,
            'email' => 'archived@example.com',
            'email_canonical' => 'archived@example.com',
            'is_active' => false,
            'inactive_reason' => 'Graduated',
            'inactive_at' => now()->subYear(),
            'archived_at' => now()->subYear(),
            'created_at' => now()->subYears(1),
            'updated_at' => now()->subYears(1),
        ]);

        // Preferences referencing tracks/modules that do NOT exist in catalog to trigger warnings
        DB::table('student_track_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $previousYearId,
            'track_id' => $trackId,
            'preference_rank' => 1,
            'status' => 'submitted',
        ]);

        DB::table('student_module_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $previousYearId,
            'track_id' => $trackId,
            'module_id' => $moduleId,
            'preference_rank' => 1,
            'category' => 'mandatory',
            'status' => 'submitted',
        ]);

        // Archive endpoint should return this student
        $archiveResponse = $this->withToken($this->adminToken)->getJson('/api/students/archive');

        $archiveResponse->assertStatus(200)
            ->assertJsonFragment([
                'email' => 'archived@example.com',
                'inactive_reason' => 'Graduated',
            ]);

        // Restore student into current year; should succeed but return warnings
        $restoreResponse = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/restore");

        $restoreResponse->assertStatus(200)
            ->assertJsonStructure([
                'message',
                'warnings',
            ]);

        $warnings = $restoreResponse->json('warnings');
        $this->assertIsArray($warnings);

        // There must now be a current-year intake row, active, with cleared inactive/archive metadata
        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'year_id' => $currentYearId,
            'is_active' => true,
        ]);

        $currentIntake = DB::table('intake_students')
            ->where('user_id', $userId)
            ->where('year_id', $currentYearId)
            ->first();

        $this->assertNull($currentIntake->inactive_reason);
        $this->assertNull($currentIntake->inactive_at);
        $this->assertNull($currentIntake->archived_at);
    }

    public function test_reset_student_submission_deletes_preferences_and_resets_enrollment()
    {
        $yearId = $this->currentYearId;
        $userId = (string) \Illuminate\Support\Str::ulid();

        // Use an existing track/module from seed data
        $track = DB::table('tracks')->first();
        if (! $track) {
            $trackId = DB::table('tracks')->insertGetId([
                'track_name' => 'Reset Track',
                'track_code' => 'RESET-TRACK',
                'description' => 'Track for reset tests',
                'color_hex' => '#222222',
                'is_general' => false,
                'is_active' => true,
            ]);
        } else {
            $trackId = $track->track_id;
        }

        $module = DB::table('modules')->first();
        if (! $module) {
            $moduleId = DB::table('modules')->insertGetId([
                'module_code' => 'RESET-101',
                'module_name' => 'Reset Module',
                'description' => 'Module for reset tests',
                'credits' => 10,
                'semester' => 'FLEXIBLE',
                'min_capacity' => 5,
                'is_active' => true,
                'created_at' => now(),
            ]);
        } else {
            $moduleId = $module->module_id;
        }

        // Create user
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Reset',
            'last_name' => 'Student',
            'email' => 'reset@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Intake row with completed enrollment
        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'email' => 'reset@example.com',
            'email_canonical' => 'reset@example.com',
            'is_active' => true,
            'enrollment_completed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Existing submitted preferences
        DB::table('student_track_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'track_id' => $trackId,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);

        DB::table('student_module_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'track_id' => $trackId,
            'module_id' => $moduleId,
            'preference_rank' => 1,
            'category' => 'mandatory',
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);

        // Reset submission
        $response = $this->withToken($this->adminToken)->deleteJson("/api/students/{$userId}");

        $response->assertStatus(200)
            ->assertJson([
                'message' => 'Student submission deleted successfully',
                'mode' => 'delete',
            ]);

        // Preferences should be deleted
        $this->assertDatabaseMissing('student_track_preferences', [
            'user_id' => $userId,
        ]);

        $this->assertDatabaseMissing('student_module_preferences', [
            'user_id' => $userId,
        ]);

        // Enrollment status should be reset
        $intake = DB::table('intake_students')->where('user_id', $userId)->where('year_id', $yearId)->first();
        $this->assertNull($intake->enrollment_completed_at);
    }

    public function test_deactivate_without_reason_is_allowed()
    {
        $yearId = $this->currentYearId;
        $userId = (string) \Illuminate\Support\Str::ulid();

        // Use an existing track from seed data
        $track = DB::table('tracks')->first();
        if (! $track) {
            $trackId = DB::table('tracks')->insertGetId([
                'track_name' => 'No Reason Track',
                'track_code' => 'NOR-TRACK',
                'description' => 'Track for no reason test',
                'color_hex' => '#333333',
                'is_general' => false,
                'is_active' => true,
            ]);
        } else {
            $trackId = $track->track_id;
        }

        // Create user
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'NoReason',
            'last_name' => 'Student',
            'email' => 'noreason@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Intake row (active & completed enrollment)
        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'email' => 'noreason@example.com',
            'email_canonical' => 'noreason@example.com',
            'is_active' => true,
            'enrollment_completed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Deactivate without reason (reason is optional)
        $response = $this->withToken($this->adminToken)->patchJson("/api/students/{$userId}/toggle-active", []);

        $response->assertStatus(200)
            ->assertJson([
                'is_active' => false,
            ]);

        // Intake row should be inactive, with null reason but inactive_at set
        $intake = DB::table('intake_students')->where('user_id', $userId)->where('year_id', $yearId)->first();
        $this->assertFalse((bool) $intake->is_active);
        $this->assertNull($intake->inactive_reason); // Reason is optional, can be null
        $this->assertNotNull($intake->inactive_at);
        $this->assertNull($intake->enrollment_completed_at);
    }

    public function test_draft_preferences_appear_in_student_details_with_status_field()
    {
        $yearId = $this->currentYearId;
        $userId = (string) \Illuminate\Support\Str::ulid();

        $track = DB::table('tracks')->first();
        if (! $track) {
            $trackId = DB::table('tracks')->insertGetId([
                'track_name' => 'Draft Track',
                'track_code' => 'DRF-TRACK',
                'description' => 'Track for draft visibility test',
                'color_hex' => '#aaaaaa',
                'is_general' => false,
                'is_active' => true,
            ]);
        } else {
            $trackId = $track->track_id;
        }

        $module = DB::table('modules')->first();
        if (! $module) {
            $moduleId = DB::table('modules')->insertGetId([
                'module_code' => 'DRF-101',
                'module_name' => 'Draft Module',
                'description' => 'Module for draft visibility test',
                'credits' => 10,
                'semester' => 'FLEXIBLE',
                'min_capacity' => 5,
                'is_active' => true,
                'created_at' => now(),
            ]);
        } else {
            $moduleId = $module->module_id;
        }

        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Draft',
            'last_name' => 'Student',
            'email' => 'draft.student@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'email' => 'draft.student@example.com',
            'email_canonical' => 'draft.student@example.com',
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Insert DRAFT preferences (not yet submitted)
        DB::table('student_track_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'track_id' => $trackId,
            'preference_rank' => 1,
            'status' => 'draft',
        ]);

        DB::table('student_module_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $yearId,
            'track_id' => $trackId,
            'module_id' => $moduleId,
            'preference_rank' => 1,
            'category' => 'mandatory',
            'status' => 'draft',
        ]);

        $response = $this->withToken($this->adminToken)->getJson('/api/students');

        $response->assertStatus(200);

        $students = $response->json('data');
        $student = collect($students)->firstWhere('email', 'draft.student@example.com');

        $this->assertNotNull($student, 'Draft student should appear in admin student list');

        // The student status should be 'warning' (incomplete/draft)
        $this->assertEquals('warning', $student['status']);

        // details.tracks should contain the draft track with status 'draft'
        $tracks = $student['details']['tracks'] ?? [];
        $this->assertNotEmpty($tracks, 'Draft track should appear in details.tracks');
        $primaryTrack = collect($tracks)->firstWhere('priority', 'Primary');
        $this->assertNotNull($primaryTrack, 'Primary track entry should exist');
        $this->assertEquals('draft', $primaryTrack['status'], 'Track status should be draft');

        // details.modules should contain the draft module with status 'draft'
        $modules = $student['details']['modules'] ?? [];
        $this->assertNotEmpty($modules, 'Draft module should appear in details.modules');
        $draftModule = collect($modules)->first(fn ($m) => $m['status'] === 'draft');
        $this->assertNotNull($draftModule, 'At least one module should have status draft');
    }

    public function test_archive_include_all_bypasses_retention_window()
    {
        $previousYearId = $this->previousYearId;
        $userId = (string) \Illuminate\Support\Str::ulid();

        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'OldArchived',
            'last_name' => 'Student',
            'email' => 'old.archived@example.com',
            'role' => 'STUDENT',
            'created_at' => now()->subYears(3),
            'updated_at' => now()->subYears(3),
        ]);

        // Archived more than 2 years ago — outside the default retention window
        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $previousYearId,
            'email' => 'old.archived@example.com',
            'email_canonical' => 'old.archived@example.com',
            'is_active' => false,
            'inactive_reason' => 'Old graduate',
            'inactive_at' => now()->subYears(3),
            'archived_at' => now()->subYears(3),
            'created_at' => now()->subYears(3),
            'updated_at' => now()->subYears(3),
        ]);

        // Without include_all: student should NOT appear (outside 2-year window)
        $defaultResponse = $this->withToken($this->adminToken)->getJson('/api/students/archive');

        $defaultResponse->assertStatus(200);
        $defaultData = $defaultResponse->json('data');
        $found = collect($defaultData)->firstWhere('email', 'old.archived@example.com');
        $this->assertNull($found, 'Student archived >2 years ago should be hidden by default');

        // With include_all=true: student SHOULD appear
        $allResponse = $this->withToken($this->adminToken)->getJson('/api/students/archive?include_all=true');

        $allResponse->assertStatus(200);
        $allData = $allResponse->json('data');
        $foundInAll = collect($allData)->firstWhere('email', 'old.archived@example.com');
        $this->assertNotNull($foundInAll, 'Student archived >2 years ago should appear with include_all=true');
    }
}
