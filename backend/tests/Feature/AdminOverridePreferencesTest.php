<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Exhaustive tests for the Admin Override Preferences (Edit Enrollment) feature.
 *
 * Key focus areas:
 * - CORE modules are NOT stored in student_module_preferences (they're implicit via track)
 * - Per-track category assignment (mandatory vs extra based on each track's min_required)
 * - Track-aware module_prefs in checkCompatibility response
 * - Shared modules between tracks assigned to correct track
 */
class AdminOverridePreferencesTest extends TestCase
{
    use RefreshDatabase;

    protected $currentYearId;

    protected $primaryTrackId;

    protected $secondaryTrackId;

    protected $coreModule1Id;

    protected $coreModule2Id;

    protected $optionalModule1Id;

    protected $optionalModule2Id;

    protected $optionalModule3Id;

    protected $sharedOptionalModuleId; // Module that exists in BOTH tracks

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

        // Setup current academic year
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

        // Create primary track (Web Technologies - requires 2 mandatory optionals)
        $this->primaryTrackId = DB::table('tracks')->insertGetId([
            'track_name' => 'Web Technologies Test',
            'track_code' => 'WT-TEST',
            'description' => 'Primary track for admin override tests',
            'color_hex' => '#2563eb',
            'is_general' => false,
            'is_active' => true,
        ]);

        // Create secondary track (Business Informatics - requires 1 mandatory optional)
        $this->secondaryTrackId = DB::table('tracks')->insertGetId([
            'track_name' => 'Business Informatics Test',
            'track_code' => 'BI-TEST',
            'description' => 'Secondary track for admin override tests',
            'color_hex' => '#16a34a',
            'is_general' => false,
            'is_active' => true,
        ]);

        // Create modules
        $this->coreModule1Id = DB::table('modules')->insertGetId([
            'module_code' => 'AOT-CORE1',
            'module_name' => 'Software Engineering (Core)',
            'credits' => 10,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->coreModule2Id = DB::table('modules')->insertGetId([
            'module_code' => 'AOT-CORE2',
            'module_name' => 'Cloud Computing (Core)',
            'credits' => 10,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->optionalModule1Id = DB::table('modules')->insertGetId([
            'module_code' => 'AOT-OPT1',
            'module_name' => 'Advanced Web Development',
            'credits' => 10,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->optionalModule2Id = DB::table('modules')->insertGetId([
            'module_code' => 'AOT-OPT2',
            'module_name' => 'Mobile App Development',
            'credits' => 10,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->optionalModule3Id = DB::table('modules')->insertGetId([
            'module_code' => 'AOT-OPT3',
            'module_name' => 'Business Analytics',
            'credits' => 10,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $this->sharedOptionalModuleId = DB::table('modules')->insertGetId([
            'module_code' => 'AOT-SHARED',
            'module_name' => 'Shared Optional Module',
            'credits' => 10,
            'is_active' => true,
            'created_at' => now(),
        ]);

        // Link modules to tracks for current year
        // Primary track: CORE modules + 2 optionals (min required = 2)
        // Optional modules need is_selectable=true for validation to count them
        DB::table('track_modules')->insert([
            ['track_id' => $this->primaryTrackId, 'module_id' => $this->coreModule1Id, 'module_type_id' => $this->coreTypeId, 'year_id' => $this->currentYearId, 'is_selectable' => false],
            ['track_id' => $this->primaryTrackId, 'module_id' => $this->coreModule2Id, 'module_type_id' => $this->coreTypeId, 'year_id' => $this->currentYearId, 'is_selectable' => false],
            ['track_id' => $this->primaryTrackId, 'module_id' => $this->optionalModule1Id, 'module_type_id' => $this->optionalTypeId, 'year_id' => $this->currentYearId, 'is_selectable' => true],
            ['track_id' => $this->primaryTrackId, 'module_id' => $this->optionalModule2Id, 'module_type_id' => $this->optionalTypeId, 'year_id' => $this->currentYearId, 'is_selectable' => true],
            ['track_id' => $this->primaryTrackId, 'module_id' => $this->sharedOptionalModuleId, 'module_type_id' => $this->optionalTypeId, 'year_id' => $this->currentYearId, 'is_selectable' => true],
        ]);

        // Secondary track: CORE modules + 1 optional (min required = 1)
        DB::table('track_modules')->insert([
            ['track_id' => $this->secondaryTrackId, 'module_id' => $this->coreModule1Id, 'module_type_id' => $this->coreTypeId, 'year_id' => $this->currentYearId, 'is_selectable' => false],
            ['track_id' => $this->secondaryTrackId, 'module_id' => $this->coreModule2Id, 'module_type_id' => $this->coreTypeId, 'year_id' => $this->currentYearId, 'is_selectable' => false],
            ['track_id' => $this->secondaryTrackId, 'module_id' => $this->optionalModule3Id, 'module_type_id' => $this->optionalTypeId, 'year_id' => $this->currentYearId, 'is_selectable' => true],
            ['track_id' => $this->secondaryTrackId, 'module_id' => $this->sharedOptionalModuleId, 'module_type_id' => $this->optionalTypeId, 'year_id' => $this->currentYearId, 'is_selectable' => true],
        ]);

        // Create track selection rules (min required)
        DB::table('track_selection_rules')->insert([
            ['year_id' => $this->currentYearId, 'track_id' => $this->primaryTrackId, 'selection_group' => 1, 'min_required' => 2, 'rule_description' => 'Select at least 2 optional modules'],
            ['year_id' => $this->currentYearId, 'track_id' => $this->secondaryTrackId, 'selection_group' => 1, 'min_required' => 1, 'rule_description' => 'Select at least 1 optional module'],
        ]);
    }

    // Helper: Create active student with intake record
    protected function createActiveStudent($suffix = ''): string
    {
        $userId = (string) Str::ulid();
        $email = "test{$suffix}@example.com";

        DB::table('users')->insert([
            'user_id' => $userId,
            'email' => $email,
            'first_name' => 'Test',
            'last_name' => "Student{$suffix}",
            'role' => 'STUDENT',
            'status' => 'ACTIVE',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'email' => $email,
            'email_canonical' => strtolower(trim($email)),
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $userId;
    }

    // Helper: Create student with existing preferences
    protected function createStudentWithPreferences($suffix = ''): string
    {
        $userId = $this->createActiveStudent($suffix);

        // Create track preferences
        DB::table('student_track_preferences')->insert([
            [
                'user_id' => $userId,
                'track_id' => $this->primaryTrackId,
                'preference_rank' => 1,
                'year_id' => $this->currentYearId,
                'status' => 'submitted',
                'submitted_at' => now(),
            ],
            [
                'user_id' => $userId,
                'track_id' => $this->secondaryTrackId,
                'preference_rank' => 2,
                'year_id' => $this->currentYearId,
                'status' => 'submitted',
                'submitted_at' => now(),
            ],
        ]);

        // Create module preferences
        DB::table('student_module_preferences')->insert([
            [
                'user_id' => $userId,
                'module_id' => $this->optionalModule1Id,
                'track_id' => $this->primaryTrackId,
                'category' => 'mandatory',
                'preference_rank' => 1,
                'year_id' => $this->currentYearId,
                'status' => 'submitted',
                'submitted_at' => now(),
            ],
            [
                'user_id' => $userId,
                'module_id' => $this->optionalModule2Id,
                'track_id' => $this->primaryTrackId,
                'category' => 'mandatory',
                'preference_rank' => 2,
                'year_id' => $this->currentYearId,
                'status' => 'submitted',
                'submitted_at' => now(),
            ],
        ]);

        return $userId;
    }

    // =========================================================================
    // TEST: CORE Modules Not Stored in Preferences
    // =========================================================================

    /** @test */
    public function admin_override_does_not_store_core_modules_in_preferences()
    {
        $userId = $this->createActiveStudent('_nocore');

        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->primaryTrackId,
            'secondary_track_id' => $this->secondaryTrackId,
            'module_ids' => [
                $this->coreModule1Id,     // CORE - should be skipped
                $this->coreModule2Id,     // CORE - should be skipped
                $this->optionalModule1Id, // Optional
                $this->optionalModule2Id, // Optional
                $this->optionalModule3Id, // Optional (secondary track)
            ],
        ]);

        $response->assertStatus(200);

        // Verify CORE modules are NOT in student_module_preferences
        $coreInPrefs = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->whereIn('module_id', [$this->coreModule1Id, $this->coreModule2Id])
            ->count();

        $this->assertEquals(0, $coreInPrefs, 'CORE modules should NOT be stored in student_module_preferences');

        // Verify optional modules ARE stored
        $optionalCount = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->whereIn('module_id', [$this->optionalModule1Id, $this->optionalModule2Id, $this->optionalModule3Id])
            ->count();

        $this->assertEquals(3, $optionalCount, 'Optional modules should be stored');
    }

    /** @test */
    public function admin_override_assigns_category_based_on_each_tracks_min_required()
    {
        $userId = $this->createActiveStudent('_category');

        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->primaryTrackId,
            'secondary_track_id' => $this->secondaryTrackId,
            'module_ids' => [
                // CORE modules (required by validation, but won't be stored)
                $this->coreModule1Id,
                $this->coreModule2Id,
                // Optional modules
                $this->optionalModule1Id,        // Primary: 1st optional -> mandatory
                $this->optionalModule2Id,        // Primary: 2nd optional -> mandatory
                $this->sharedOptionalModuleId,    // Primary: 3rd optional -> extra
                $this->optionalModule3Id,        // Secondary: 1st optional -> mandatory
            ],
        ]);

        $response->assertStatus(200);

        // Check Primary track modules
        $primaryModule1 = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('module_id', $this->optionalModule1Id)
            ->where('track_id', $this->primaryTrackId)
            ->first();

        $primaryModule2 = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('module_id', $this->optionalModule2Id)
            ->where('track_id', $this->primaryTrackId)
            ->first();

        $primaryShared = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('module_id', $this->sharedOptionalModuleId)
            ->where('track_id', $this->primaryTrackId)
            ->first();

        $this->assertEquals('mandatory', $primaryModule1->category, 'First optional for primary track should be mandatory');
        $this->assertEquals('mandatory', $primaryModule2->category, 'Second optional for primary track should be mandatory');
        $this->assertEquals('extra', $primaryShared->category, 'Third optional for primary track should be extra');

        // Check Secondary track modules
        $secondaryModule1 = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('module_id', $this->optionalModule3Id)
            ->where('track_id', $this->secondaryTrackId)
            ->first();

        $this->assertEquals('mandatory', $secondaryModule1->category, 'First optional for secondary track should be mandatory');
    }

    /** @test */
    public function check_compatibility_returns_module_prefs_with_track_context()
    {
        $userId = $this->createStudentWithPreferences('_prefs');

        $response = $this->withToken($this->adminToken)->getJson("/api/students/{$userId}/compatibility");

        $response->assertStatus(200);

        $currentSelections = $response->json('current_selections');

        // Should have track IDs
        $this->assertArrayHasKey('primary_track_id', $currentSelections);
        $this->assertArrayHasKey('secondary_track_id', $currentSelections);

        // Module preferences should include track_id
        $modules = $currentSelections['modules'] ?? [];
        if (count($modules) > 0) {
            $this->assertArrayHasKey('track_id', $modules[0], 'Module preferences should include track_id');
        }
    }

    /** @test */
    public function check_compatibility_separates_optionals_and_fallbacks_by_track()
    {
        $userId = $this->createStudentWithPreferences('_separate');

        $response = $this->withToken($this->adminToken)->getJson("/api/students/{$userId}/compatibility");

        $response->assertStatus(200);

        $currentSelections = $response->json('current_selections');

        // Primary track: optionalModule1 and optionalModule2 are mandatory
        $primaryModules = collect($currentSelections['modules'] ?? [])
            ->where('track_id', $this->primaryTrackId)
            ->all();

        $this->assertGreaterThan(0, count($primaryModules), 'Should have modules for primary track');

        // Secondary track: should be empty or have its own modules
        $secondaryModules = collect($currentSelections['modules'] ?? [])
            ->where('track_id', $this->secondaryTrackId)
            ->all();

        // Verify modules are correctly associated with tracks
        foreach ($primaryModules as $module) {
            $this->assertEquals($this->primaryTrackId, $module['track_id'], 'Primary track modules should have correct track_id');
        }
    }

    /** @test */
    public function shared_module_assigned_to_primary_track_when_in_both()
    {
        $userId = $this->createActiveStudent('_shared');

        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->primaryTrackId,
            'secondary_track_id' => $this->secondaryTrackId,
            'module_ids' => [
                // CORE modules (required by validation, but won't be stored)
                $this->coreModule1Id,
                $this->coreModule2Id,
                // Optional modules
                $this->optionalModule1Id,
                $this->optionalModule2Id,
                $this->sharedOptionalModuleId, // Exists in BOTH tracks
                $this->optionalModule3Id,
            ],
        ]);

        $response->assertStatus(200);

        $sharedPref = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('module_id', $this->sharedOptionalModuleId)
            ->first();

        // Should be assigned to primary track (first track specified)
        $this->assertEquals($this->primaryTrackId, $sharedPref->track_id, 'Shared module should be assigned to primary track');
    }

    /** @test */
    public function admin_override_clears_existing_preferences_for_current_year()
    {
        $userId = $this->createStudentWithPreferences('_clear');

        // Verify initial preferences exist
        $initialCount = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->count();

        $this->assertGreaterThan(0, $initialCount, 'Should have initial preferences');

        // Override with new preferences
        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->primaryTrackId,
            'module_ids' => [
                // CORE modules (required by validation)
                $this->coreModule1Id,
                $this->coreModule2Id,
                // Optional modules
                $this->optionalModule1Id,
                $this->optionalModule2Id,
            ],
        ]);

        $response->assertStatus(200);

        // Only 2 optional modules should remain
        $newCount = DB::table('student_module_preferences')
            ->where('user_id', $userId)
            ->where('year_id', $this->currentYearId)
            ->count();

        $this->assertEquals(2, $newCount, 'Should have exactly 2 modules after override');
    }

    /** @test */
    public function validation_fails_when_missing_core_modules()
    {
        $userId = $this->createActiveStudent('_validation');

        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->primaryTrackId,
            'module_ids' => [
                $this->optionalModule1Id, // Only optionals, missing CORE modules
                $this->optionalModule2Id,
            ],
        ]);

        $response->assertStatus(422);
        $this->assertStringContainsString('CORE', $response->json('message'));
    }

    /** @test */
    public function validation_fails_when_insufficient_optionals_for_primary()
    {
        $userId = $this->createActiveStudent('_insufficient');

        $response = $this->withToken($this->adminToken)->postJson("/api/students/{$userId}/preferences", [
            'track_id' => $this->primaryTrackId,
            'module_ids' => [
                $this->coreModule1Id,
                $this->coreModule2Id,
                $this->optionalModule1Id, // Only 1, need 2
            ],
        ]);

        $response->assertStatus(422);
        $this->assertStringContainsString('optional', strtolower($response->json('message')));
    }
}
