<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class ReturningStudentsTest extends TestCase
{
    use RefreshDatabase;

    protected $currentYearId;

    protected $previousYearId;

    protected $trackId;

    protected $moduleId;

    protected $moduleTypeId;

    protected $adminUser;

    protected $adminToken;

    protected function setUp(): void
    {
        parent::setUp();

        // Create admin user and token for API authentication
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);
        $this->adminToken = $this->adminUser->createToken('test-token')->plainTextToken;

        // Ensure current and previous academic years exist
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

        $previous = DB::table('academic_years')->where('year_label', '2024/2025')->first();
        if (! $previous) {
            $this->previousYearId = DB::table('academic_years')->insertGetId([
                'year_label' => '2024/2025',
                'start_date' => '2024-09-01',
                'end_date' => '2025-06-30',
                'is_current' => false,
                'selection_open' => false,
            ]);
        } else {
            $this->previousYearId = $previous->year_id;
        }

        // Create track
        $track = DB::table('tracks')->first();
        if (! $track) {
            $this->trackId = DB::table('tracks')->insertGetId([
                'track_name' => 'Returning Test Track',
                'track_code' => 'RET-TRACK',
                'description' => 'Track for returning student tests',
                'color_hex' => '#3b82f6',
                'is_general' => false,
                'is_active' => true,
            ]);
        } else {
            $this->trackId = $track->track_id;
        }

        // Get or create module type
        $coreType = DB::table('module_types')->where('type_name', 'CORE')->first();
        if (! $coreType) {
            $this->moduleTypeId = DB::table('module_types')->insertGetId([
                'type_name' => 'CORE',
            ]);
        } else {
            $this->moduleTypeId = $coreType->type_id;
        }

        // Create module
        $module = DB::table('modules')->first();
        if (! $module) {
            $this->moduleId = DB::table('modules')->insertGetId([
                'module_code' => 'RET-101',
                'module_name' => 'Returning Test Module',
                'description' => 'Module for returning student tests',
                'credits' => 10,
                'semester' => 'SEMESTER_1',
                'min_capacity' => 5,
                'is_active' => true,
                'created_at' => now(),
            ]);
        } else {
            $this->moduleId = $module->module_id;
        }

        // Link module to track for current year
        DB::table('track_modules')->updateOrInsert(
            [
                'track_id' => $this->trackId,
                'module_id' => $this->moduleId,
                'year_id' => $this->currentYearId,
            ],
            [
                'module_type_id' => $this->moduleTypeId,
                'display_order' => 1,
                'is_selectable' => true,
            ]
        );
    }

    public function test_compatibility_check_returns_archived_student_with_selections()
    {
        $userId = (string) Str::ulid();

        // Create archived student from previous year
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Returning',
            'last_name' => 'Student',
            'email' => 'returning@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'email' => 'returning@example.com',
            'email_canonical' => 'returning@example.com',
            'is_active' => false,
            'archived_at' => now()->subMonth(),
            'created_at' => now()->subYear(),
            'updated_at' => now()->subYear(),
        ]);

        // Previous year track preference
        DB::table('student_track_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'track_id' => $this->trackId,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now()->subYear(),
        ]);

        // Previous year module preference
        DB::table('student_module_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'track_id' => $this->trackId,
            'module_id' => $this->moduleId,
            'preference_rank' => 1,
            'category' => 'mandatory',
            'status' => 'submitted',
            'submitted_at' => now()->subYear(),
        ]);

        // Call compatibility endpoint
        $response = $this->withToken($this->adminToken)->getJson("/api/students/{$userId}/compatibility");

        $response->assertStatus(200)
            ->assertJsonStructure([
                'student' => [
                    'user_id',
                    'name',
                    'email',
                    'previous_year',
                ],
                'compatibility' => [
                    'tracks',
                    'modules',
                    'common_modules',
                ],
                'available_tracks',
                'current_year',
            ]);

        // Verify the student info
        $data = $response->json();
        $this->assertEquals($userId, $data['student']['user_id']);
        $this->assertEquals('Returning Student', $data['student']['name']);

        // Verify tracks compatibility
        $this->assertCount(1, $data['compatibility']['tracks']);
        $this->assertTrue($data['compatibility']['tracks'][0]['available']);

        // Verify modules compatibility
        $this->assertCount(1, $data['compatibility']['modules']);
        $this->assertTrue($data['compatibility']['modules'][0]['available']);

        // compatibility.common_modules is always an array (empty if no COMMON_ALL in previous year)
        $this->assertIsArray($data['compatibility']['common_modules']);
    }

    public function test_compatibility_check_includes_common_modules_when_previous_year_has_common_all()
    {
        $commonTypeId = DB::table('module_types')->where('type_name', 'COMMON_ALL')->first()?->type_id;
        if (! $commonTypeId) {
            $commonTypeId = DB::table('module_types')->insertGetId(['type_name' => 'COMMON_ALL']);
        }

        $commonModuleId = DB::table('modules')->insertGetId([
            'module_code' => 'COMM-101',
            'module_name' => 'Common Module for All Tracks',
            'credits' => 5,
            'is_active' => true,
            'created_at' => now(),
        ]);

        DB::table('track_modules')->insert([
            'track_id' => $this->trackId,
            'module_id' => $commonModuleId,
            'year_id' => $this->previousYearId,
            'module_type_id' => $commonTypeId,
            'display_order' => 1,
            'is_selectable' => false,
        ]);

        DB::table('track_modules')->insert([
            'track_id' => $this->trackId,
            'module_id' => $commonModuleId,
            'year_id' => $this->currentYearId,
            'module_type_id' => $commonTypeId,
            'display_order' => 1,
            'is_selectable' => false,
        ]);

        $userId = (string) Str::ulid();
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Common',
            'last_name' => 'Student',
            'email' => 'common.mod@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'email' => 'common.mod@example.com',
            'email_canonical' => 'common.mod@example.com',
            'is_active' => false,
            'archived_at' => now()->subMonth(),
            'created_at' => now()->subYear(),
            'updated_at' => now()->subYear(),
        ]);
        DB::table('student_track_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'track_id' => $this->trackId,
            'preference_rank' => 1,
            'status' => 'submitted',
        ]);

        $response = $this->withToken($this->adminToken)->getJson("/api/students/{$userId}/compatibility");
        $response->assertStatus(200);

        $data = $response->json();
        $this->assertNotEmpty($data['compatibility']['common_modules']);
        $commonMod = collect($data['compatibility']['common_modules'])->firstWhere('module_id', $commonModuleId);
        $this->assertNotNull($commonMod, 'COMMON_ALL module should appear in compatibility.common_modules');
        $this->assertTrue($commonMod['available'], 'Module in both years should be available');
        $this->assertEquals('common', $commonMod['category']);
    }

    public function test_compatibility_check_marks_unavailable_tracks_correctly()
    {
        $userId = (string) Str::ulid();

        // Create a track that is NOT in current year curriculum
        $discontinuedTrackId = DB::table('tracks')->insertGetId([
            'track_name' => 'Discontinued Track',
            'track_code' => 'DISC-TRK',
            'description' => 'Track that was discontinued',
            'color_hex' => '#ff0000',
            'is_general' => false,
            'is_active' => false, // Inactive track
        ]);

        // Create archived student
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Old',
            'last_name' => 'Student',
            'email' => 'old@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'email' => 'old@example.com',
            'email_canonical' => 'old@example.com',
            'is_active' => false,
            'archived_at' => now()->subMonth(),
            'created_at' => now()->subYear(),
            'updated_at' => now()->subYear(),
        ]);

        // Previous year track preference with discontinued track
        DB::table('student_track_preferences')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'track_id' => $discontinuedTrackId,
            'preference_rank' => 1,
            'status' => 'submitted',
        ]);

        $response = $this->withToken($this->adminToken)->getJson("/api/students/{$userId}/compatibility");

        $response->assertStatus(200);

        $data = $response->json();
        $this->assertCount(1, $data['compatibility']['tracks']);
        $this->assertFalse($data['compatibility']['tracks'][0]['available']);
        $this->assertEquals('Track discontinued', $data['compatibility']['tracks'][0]['reason']);
    }

    public function test_admin_override_creates_preferences_for_current_year()
    {
        $userId = (string) Str::ulid();

        // Create archived student
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Override',
            'last_name' => 'Student',
            'email' => 'override@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'email' => 'override@example.com',
            'email_canonical' => 'override@example.com',
            'is_active' => false,
            'archived_at' => now()->subMonth(),
            'created_at' => now()->subYear(),
            'updated_at' => now()->subYear(),
        ]);

        // Admin override request
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [$this->moduleId],
            'is_partial_enrollment' => true,
            'admin_notes' => 'Retaking failed module',
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'message' => 'Student preferences assigned successfully',
                'track_id' => $this->trackId,
                'module_count' => 1,
                'is_partial_enrollment' => true,
            ]);

        // Verify intake row created for current year
        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'is_active' => true,
            'is_partial_enrollment' => true,
            'admin_notes' => 'Retaking failed module',
        ]);

        // Verify track preference created
        $this->assertDatabaseHas('student_track_preferences', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'track_id' => $this->trackId,
            'preference_rank' => 1,
            'status' => 'submitted',
        ]);

        // Note: CORE modules are NOT stored in student_module_preferences
        // Only OPTIONAL modules are stored there. CORE modules are implicit.
        // For this test with a CORE module, we only verify track preference and enrollment completion.

        // Verify enrollment is marked as completed
        $intake = DB::table('intake_students')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->first();
        $this->assertNotNull($intake->enrollment_completed_at);
    }

    public function test_admin_override_requires_track_and_modules()
    {
        $userId = (string) Str::ulid();

        // Create archived student
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Validation',
            'last_name' => 'Student',
            'email' => 'validation@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'email' => 'validation@example.com',
            'email_canonical' => 'validation@example.com',
            'is_active' => false,
            'archived_at' => now()->subMonth(),
            'created_at' => now()->subYear(),
            'updated_at' => now()->subYear(),
        ]);

        // Missing track_id
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'module_ids' => [$this->moduleId],
        ]);
        $response->assertStatus(422);

        // Missing module_ids
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
        ]);
        $response->assertStatus(422);

        // Empty module_ids
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [],
        ]);
        $response->assertStatus(422);
    }

    public function test_admin_override_with_secondary_track()
    {
        $userId = (string) Str::ulid();

        // Create a second track
        $secondTrackId = DB::table('tracks')->insertGetId([
            'track_name' => 'Secondary Track',
            'track_code' => 'SEC-TRK',
            'description' => 'Secondary track for testing',
            'color_hex' => '#10b981',
            'is_general' => false,
            'is_active' => true,
        ]);

        // Link module to second track for current year
        DB::table('track_modules')->insert([
            'track_id' => $secondTrackId,
            'module_id' => $this->moduleId,
            'year_id' => $this->currentYearId,
            'module_type_id' => $this->moduleTypeId,
            'display_order' => 1,
            'is_selectable' => true,
        ]);

        // Create archived student
        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'TwoTrack',
            'last_name' => 'Student',
            'email' => 'twotrack@example.com',
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'email' => 'twotrack@example.com',
            'email_canonical' => 'twotrack@example.com',
            'is_active' => false,
            'archived_at' => now()->subMonth(),
            'created_at' => now()->subYear(),
            'updated_at' => now()->subYear(),
        ]);

        // Admin override with secondary track
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'secondary_track_id' => $secondTrackId,
            'module_ids' => [$this->moduleId],
            'is_partial_enrollment' => true, // Only 1 module provided (CORE), so use partial enrollment
        ]);

        $response->assertStatus(200);

        // Verify both track preferences created
        $this->assertDatabaseHas('student_track_preferences', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'track_id' => $this->trackId,
            'preference_rank' => 1,
        ]);

        $this->assertDatabaseHas('student_track_preferences', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'track_id' => $secondTrackId,
            'preference_rank' => 2,
        ]);
    }
}
