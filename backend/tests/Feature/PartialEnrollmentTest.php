<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Comprehensive tests for Partial Enrollment feature
 *
 * Covers:
 * - Admin override sets partial enrollment flag
 * - Partial enrollment students only show assigned modules (no auto-adding CORE)
 * - Reset submission clears partial enrollment flag
 * - Form config is_selectable respected
 * - min_required determines mandatory vs extra category
 * - Year-scoped unique constraints work correctly
 */
class PartialEnrollmentTest extends TestCase
{
    use RefreshDatabase;

    protected $currentYearId;

    protected $previousYearId;

    protected $trackId;

    protected $secondaryTrackId;

    protected $coreModule1Id;

    protected $coreModule2Id;

    protected $coreModule3Id;

    protected $optionalModule1Id;

    protected $optionalModule2Id;

    protected $optionalModule3Id;

    protected $coreTypeId;

    protected $optionalTypeId;

    protected $adminUser;

    protected $adminToken;

    protected function setUp(): void
    {
        parent::setUp();

        // Create admin user and token for API authentication
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);
        $this->adminToken = $this->adminUser->createToken('test-token')->plainTextToken;

        // Setup academic years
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

        // Setup module types
        $coreType = DB::table('module_types')->where('type_name', 'CORE')->first();
        if (! $coreType) {
            $this->coreTypeId = DB::table('module_types')->insertGetId(['type_name' => 'CORE']);
        } else {
            $this->coreTypeId = $coreType->type_id;
        }

        $optionalType = DB::table('module_types')->where('type_name', 'OPTIONAL')->first();
        if (! $optionalType) {
            $this->optionalTypeId = DB::table('module_types')->insertGetId(['type_name' => 'OPTIONAL']);
        } else {
            $this->optionalTypeId = $optionalType->type_id;
        }

        // Create primary track
        $this->trackId = DB::table('tracks')->insertGetId([
            'track_name' => 'Partial Enrollment Test Track',
            'track_code' => 'PART-TRK',
            'description' => 'Track for partial enrollment tests',
            'color_hex' => '#3b82f6',
            'is_general' => false,
            'is_active' => true,
        ]);

        // Create secondary track
        $this->secondaryTrackId = DB::table('tracks')->insertGetId([
            'track_name' => 'Secondary Test Track',
            'track_code' => 'SEC-TRK',
            'description' => 'Secondary track for tests',
            'color_hex' => '#10b981',
            'is_general' => false,
            'is_active' => true,
        ]);

        // Create modules
        $this->coreModule1Id = DB::table('modules')->insertGetId([
            'module_code' => 'PCORE001',
            'module_name' => 'Partial Core Module 1',
            'credits' => 15,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->coreModule2Id = DB::table('modules')->insertGetId([
            'module_code' => 'PCORE002',
            'module_name' => 'Partial Core Module 2',
            'credits' => 15,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->coreModule3Id = DB::table('modules')->insertGetId([
            'module_code' => 'PCORE003',
            'module_name' => 'Partial Core Module 3',
            'credits' => 15,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->optionalModule1Id = DB::table('modules')->insertGetId([
            'module_code' => 'POPT001',
            'module_name' => 'Partial Optional Module 1',
            'credits' => 15,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->optionalModule2Id = DB::table('modules')->insertGetId([
            'module_code' => 'POPT002',
            'module_name' => 'Partial Optional Module 2',
            'credits' => 15,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->optionalModule3Id = DB::table('modules')->insertGetId([
            'module_code' => 'POPT003',
            'module_name' => 'Partial Optional Module 3',
            'credits' => 15,
            'is_active' => true,
            'created_at' => now(),
        ]);

        // Link modules to primary track for CURRENT year
        $this->attachModule($this->trackId, $this->coreModule1Id, $this->coreTypeId, 1, $this->currentYearId, false);
        $this->attachModule($this->trackId, $this->coreModule2Id, $this->coreTypeId, 2, $this->currentYearId, false);
        $this->attachModule($this->trackId, $this->coreModule3Id, $this->coreTypeId, 3, $this->currentYearId, false);
        $this->attachModule($this->trackId, $this->optionalModule1Id, $this->optionalTypeId, 4, $this->currentYearId, true);
        $this->attachModule($this->trackId, $this->optionalModule2Id, $this->optionalTypeId, 5, $this->currentYearId, true);
        $this->attachModule($this->trackId, $this->optionalModule3Id, $this->optionalTypeId, 6, $this->currentYearId, true);

        // Link some modules to previous year (for archived student testing)
        $this->attachModule($this->trackId, $this->coreModule1Id, $this->coreTypeId, 1, $this->previousYearId, false);
        $this->attachModule($this->trackId, $this->coreModule2Id, $this->coreTypeId, 2, $this->previousYearId, false);
        $this->attachModule($this->trackId, $this->optionalModule1Id, $this->optionalTypeId, 3, $this->previousYearId, true);

        // Create selection rule (min_required = 2)
        DB::table('track_selection_rules')->insert([
            'track_id' => $this->trackId,
            'year_id' => $this->currentYearId,
            'min_required' => 2,
        ]);
    }

    /**
     * Helper: Attach module to track for a year
     */
    protected function attachModule($trackId, $moduleId, $moduleTypeId, $displayOrder, $yearId, $isSelectable)
    {
        DB::table('track_modules')->updateOrInsert(
            [
                'track_id' => $trackId,
                'module_id' => $moduleId,
                'year_id' => $yearId,
            ],
            [
                'module_type_id' => $moduleTypeId,
                'display_order' => $displayOrder,
                'is_selectable' => $isSelectable,
            ]
        );
    }

    /**
     * Helper: Create an archived student from previous year
     */
    protected function createArchivedStudent($suffix = ''): string
    {
        $userId = (string) Str::ulid();
        $email = "partial{$suffix}@example.com";

        DB::table('users')->insert([
            'user_id' => $userId,
            'first_name' => 'Partial',
            'last_name' => 'Student'.$suffix,
            'email' => $email,
            'role' => 'STUDENT',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $this->previousYearId,
            'email' => $email,
            'email_canonical' => strtolower($email),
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
            'module_id' => $this->optionalModule1Id,
            'preference_rank' => 1,
            'category' => 'mandatory',
            'status' => 'submitted',
            'submitted_at' => now()->subYear(),
        ]);

        return $userId;
    }

    // =========================================================================
    // TEST: Admin Override Sets Partial Enrollment Flag
    // =========================================================================

    /** @test */
    public function admin_override_sets_partial_enrollment_flag_when_requested()
    {
        $userId = $this->createArchivedStudent('_partial');

        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [$this->coreModule1Id],
            'is_partial_enrollment' => true,
            'admin_notes' => 'Retaking core module 1 only',
        ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'is_partial_enrollment' => true,
            'admin_notes' => 'Retaking core module 1 only',
        ]);
    }

    /** @test */
    public function admin_override_defaults_to_non_partial_enrollment()
    {
        $userId = $this->createArchivedStudent('_default');

        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [
                $this->coreModule1Id,
                $this->coreModule2Id,
                $this->coreModule3Id,
                $this->optionalModule1Id,
                $this->optionalModule2Id,
            ],
        ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'is_partial_enrollment' => false,
        ]);
    }

    // =========================================================================
    // TEST: Partial Enrollment Only Shows Assigned Modules
    // =========================================================================

    /** @test */
    public function partial_enrollment_student_only_has_assigned_modules_in_preferences()
    {
        $userId = $this->createArchivedStudent('_assigned');

        // Assign only 1 optional module via admin override (core modules are NOT stored)
        $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [$this->optionalModule1Id],
            'is_partial_enrollment' => true,
        ]);

        // Verify only 1 module preference was created for current year
        $moduleCount = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->count();

        $this->assertEquals(1, $moduleCount, 'Only the assigned module should be in preferences');
    }

    // =========================================================================
    // TEST: Reset Submission Clears Partial Enrollment
    // =========================================================================

    /** @test */
    public function reset_submission_clears_partial_enrollment_flag()
    {
        $userId = $this->createArchivedStudent('_reset');

        // First, assign as partial enrollment
        $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [$this->optionalModule1Id],
            'is_partial_enrollment' => true,
            'admin_notes' => 'Partial enrollment test',
        ]);

        // Verify it's set
        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'is_partial_enrollment' => true,
        ]);

        // Reset the submission
        $response = $this->withToken($this->adminToken)->deleteJson("/api/students/{$userId}");
        $response->assertStatus(200);

        // Verify partial enrollment is cleared
        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'is_partial_enrollment' => false,
            'admin_notes' => null,
        ]);
    }

    /** @test */
    public function reset_student_can_reenroll_normally()
    {
        $userId = $this->createArchivedStudent('_reenroll');

        // Assign as partial enrollment
        $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [$this->coreModule1Id],
            'is_partial_enrollment' => true,
        ]);

        // Reset
        $this->withToken($this->adminToken)->deleteJson("/api/students/{$userId}");

        // Re-assign as full enrollment (needs all core + min 2 optionals)
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [
                $this->coreModule1Id,
                $this->coreModule2Id,
                $this->coreModule3Id,
                $this->optionalModule1Id,
                $this->optionalModule2Id,
            ],
            'is_partial_enrollment' => false,
        ]);

        $response->assertStatus(200);

        // Verify correct module count (only optional modules stored, not core)
        $moduleCount = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->count();

        $this->assertEquals(2, $moduleCount, 'Should have 2 optional modules stored');
    }

    // =========================================================================
    // TEST: min_required Determines Category
    // =========================================================================

    /** @test */
    public function optional_modules_within_min_required_are_mandatory()
    {
        $userId = $this->createArchivedStudent('_minreq');

        // Assign all core modules + 3 optional modules (min_required is 2)
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [
                $this->coreModule1Id,
                $this->coreModule2Id,
                $this->coreModule3Id,
                $this->optionalModule1Id,
                $this->optionalModule2Id,
                $this->optionalModule3Id,
            ],
        ]);

        $response->assertStatus(200);

        // First 2 should be 'mandatory', 3rd should be 'extra'
        $prefs = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->orderBy('preference_rank')
            ->get();

        $mandatoryCount = $prefs->where('category', 'mandatory')->count();
        $extraCount = $prefs->where('category', 'extra')->count();

        $this->assertEquals(2, $mandatoryCount, 'First 2 optionals should be mandatory');
        $this->assertEquals(1, $extraCount, '3rd optional should be extra (fallback)');
    }

    /** @test */
    public function core_modules_are_stored_in_preferences_for_partial_enrollment()
    {
        $userId = $this->createArchivedStudent('_core');

        // Partial enrollment with only one core module
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'is_partial_enrollment' => true,
            'module_ids' => [
                $this->coreModule1Id,
            ],
        ]);

        $response->assertStatus(200);

        // CORE modules SHOULD BE stored in student_module_preferences for partial enrollment
        $corePrefs = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->whereIn('module_id', [$this->coreModule1Id])
            ->count();

        $this->assertEquals(1, $corePrefs, 'CORE modules should be in student_module_preferences for partial enrollment');
    }

    // =========================================================================
    // TEST: Year-Scoped Unique Constraints
    // =========================================================================

    /** @test */
    public function same_student_can_have_preferences_in_different_years()
    {
        $userId = $this->createArchivedStudent('_years');

        // Assign for current year as partial enrollment
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'is_partial_enrollment' => true,
            'module_ids' => [$this->optionalModule1Id],
        ]);

        $response->assertStatus(200);

        // Verify both years have preferences (previous + current)
        $previousYearPrefs = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->previousYearId)
            ->count();

        $currentYearPrefs = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->count();

        $this->assertGreaterThan(0, $previousYearPrefs, 'Previous year preferences should exist');
        $this->assertGreaterThan(0, $currentYearPrefs, 'Current year preferences should exist');
    }

    /** @test */
    public function reassigning_same_year_replaces_previous_preferences()
    {
        $userId = $this->createArchivedStudent('_replace');

        // First assignment - partial enrollment with 1 optional module
        $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'is_partial_enrollment' => true,
            'module_ids' => [$this->optionalModule1Id],
        ]);

        // Count after first assignment
        $countAfterFirst = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->count();

        // Second assignment with different modules
        $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'is_partial_enrollment' => true,
            'module_ids' => [$this->optionalModule2Id, $this->optionalModule3Id],
        ]);

        $countAfterSecond = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->count();

        $this->assertEquals(1, $countAfterFirst);
        $this->assertEquals(2, $countAfterSecond, 'Second assignment should replace first');

        // Verify new modules are present
        $this->assertDatabaseHas('student_module_preferences', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'module_id' => $this->optionalModule2Id,
        ]);
    }

    // =========================================================================
    // TEST: Form Config is_selectable Respected
    // =========================================================================

    /** @test */
    public function compatibility_check_only_shows_selectable_optional_modules()
    {
        // Make one optional module non-selectable
        DB::table('track_modules')
            ->where('track_id', $this->trackId)
            ->where('module_id', $this->optionalModule3Id)
            ->where('year_id', $this->currentYearId)
            ->update(['is_selectable' => false]);

        $userId = $this->createArchivedStudent('_selectable');

        $response = $this->withToken($this->adminToken)->getJson("/api/students/{$userId}/compatibility");

        $response->assertStatus(200);

        $availableTracks = $response->json('available_tracks');
        $trackModules = collect($availableTracks)->firstWhere('track_id', $this->trackId);

        // Should have 3 CORE + 2 selectable OPTIONAL = 5 modules
        $moduleIds = collect($trackModules['modules'])->pluck('module_id')->toArray();

        $this->assertContains($this->coreModule1Id, $moduleIds, 'CORE modules always shown');
        $this->assertContains($this->optionalModule1Id, $moduleIds, 'Selectable optional shown');
        $this->assertContains($this->optionalModule2Id, $moduleIds, 'Selectable optional shown');
        $this->assertNotContains($this->optionalModule3Id, $moduleIds, 'Non-selectable optional hidden');
    }

    /** @test */
    public function core_modules_always_shown_regardless_of_is_selectable()
    {
        $userId = $this->createArchivedStudent('_coreshow');

        $response = $this->withToken($this->adminToken)->getJson("/api/students/{$userId}/compatibility");

        $response->assertStatus(200);

        $availableTracks = $response->json('available_tracks');
        $trackModules = collect($availableTracks)->firstWhere('track_id', $this->trackId);
        $moduleTypes = collect($trackModules['modules'])->pluck('module_type', 'module_id');

        // All 3 CORE modules should be present
        $this->assertEquals('CORE', $moduleTypes[$this->coreModule1Id] ?? null);
        $this->assertEquals('CORE', $moduleTypes[$this->coreModule2Id] ?? null);
        $this->assertEquals('CORE', $moduleTypes[$this->coreModule3Id] ?? null);
    }

    // =========================================================================
    // TEST: Admin Notes
    // =========================================================================

    /** @test */
    public function admin_notes_are_stored()
    {
        $userId = $this->createArchivedStudent('_notes');

        $notes = 'Student needs to retake CORE001 due to failed assessment in 2024';

        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [$this->coreModule1Id],
            'is_partial_enrollment' => true,
            'admin_notes' => $notes,
        ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('intake_students', [
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'admin_notes' => $notes,
        ]);
    }

    // =========================================================================
    // TEST: Edge Cases
    // =========================================================================

    /** @test */
    public function empty_module_array_fails_validation()
    {
        $userId = $this->createArchivedStudent('_empty');

        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->trackId,
            'module_ids' => [],
        ]);

        $response->assertStatus(422);
    }

    /** @test */
    public function student_not_found_returns_404()
    {
        $fakeUserId = 'non_existent_user_id_'.Str::random(10);

        $response = $this->withToken($this->adminToken)->getJson("/api/students/{$fakeUserId}/compatibility");

        $response->assertStatus(404);
    }
}
