<?php

namespace Tests\Feature;

use App\Models\Module;
use App\Models\ModuleType;
use App\Models\Track;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class YearTiedCurriculumTest extends TestCase
{
    use RefreshDatabase;

    protected $currentYearId;

    protected $previousYearId;

    protected $adminUser;

    protected $adminToken;

    protected function setUp(): void
    {
        parent::setUp();

        // Seed database using ComprehensiveSeeder to verify it works
        $this->seed(\Database\Seeders\ComprehensiveSeeder::class);

        // Get seeded years
        $this->currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        // Get the most recent year that started BEFORE the current year
        // This avoids picking up future years (e.g. 2099/2100) created by other tests
        $currentStartDate = DB::table('academic_years')->where('year_id', $this->currentYearId)->value('start_date');
        $this->previousYearId = DB::table('academic_years')
            ->where('is_current', false)
            ->where('start_date', '<', $currentStartDate)
            ->orderBy('start_date', 'desc')
            ->value('year_id');

        // Create Admin User for API requests
        $this->adminUser = \App\Models\User::where('role', 'ADMIN')->first();
        if (! $this->adminUser) {
            $this->adminUser = \App\Models\User::factory()->create(['role' => 'ADMIN']);
        }

        // Create Sanctum token for API authentication
        $this->adminToken = $this->adminUser->createToken('test-token')->plainTextToken;
    }

    /** @test */
    public function test_seeder_created_year_tied_curriculum()
    {
        // Verify track_modules has entries for current year
        $count = DB::table('track_modules')->where('year_id', $this->currentYearId)->count();
        $this->assertGreaterThan(0, $count, 'Seeder should create track_modules for current year');

        // Verify track_modules has entries for previous year
        $prevCount = DB::table('track_modules')->where('year_id', $this->previousYearId)->count();
        $this->assertGreaterThan(0, $prevCount, 'Seeder should create track_modules for previous year');

        // Modules should be same initially (cloned logic in seeder loop)
        $this->assertEquals($count, $prevCount, 'Seeder should assign same modules to both years initially');
    }

    /** @test */
    public function test_curriculum_cloning_on_new_year_creation()
    {
        // Create NEW academic year
        $response = $this->withToken($this->adminToken)->postJson('/api/admin/academic-years', [
            'year_label' => '2099/2100', // Far future
            'start_date' => '2099-09-01',
            'end_date' => '2100-06-30',
        ]);

        $response->assertStatus(201);
        $newYearId = $response->json('year_id');

        // Verify cloning
        $originalCount = DB::table('track_modules')->where('year_id', $this->currentYearId)->count();
        $clonedCount = DB::table('track_modules')->where('year_id', $newYearId)->count();

        $this->assertEquals($originalCount, $clonedCount, 'New year should have cloned curriculum modules');

        // Verify rules cloning
        $originalRules = DB::table('track_selection_rules')->where('year_id', $this->currentYearId)->count();
        $clonedRules = DB::table('track_selection_rules')->where('year_id', $newYearId)->count();

        $this->assertGreaterThan(0, $originalRules);
        $this->assertEquals($originalRules, $clonedRules, 'New year should have cloned selection rules');
    }

    /** @test */
    public function test_modifying_curriculum_affects_only_current_year()
    {
        // Pick a track that has modules in both years
        // First, verify modules exist for previous year
        $prevYearModulesCount = DB::table('track_modules')
            ->where('year_id', $this->previousYearId)
            ->count();
        $this->assertGreaterThan(0, $prevYearModulesCount, 'Seeder should create modules for previous year');

        // Get any track that has modules in the previous year
        $trackWithModules = DB::table('track_modules')
            ->where('year_id', $this->previousYearId)
            ->select('track_id')
            ->distinct()
            ->first();

        $this->assertNotNull($trackWithModules, 'Should find at least one track with modules in previous year');
        $trackId = $trackWithModules->track_id;
        $track = Track::find($trackId);
        $this->assertNotNull($track, 'Track should exist');

        // Count modules for this track in previous year
        $prevModulesCount = DB::table('track_modules')
            ->where('track_id', $trackId)
            ->where('year_id', $this->previousYearId)
            ->count();

        // Count modules in current year
        $currModulesCount = DB::table('track_modules')
            ->where('track_id', $trackId)
            ->where('year_id', $this->currentYearId)
            ->count();

        // Assert both years have modules initially (seeder should create modules for all years)
        $this->assertGreaterThan(0, $prevModulesCount, 'Previous year should have modules for selected track');
        $this->assertGreaterThan(0, $currModulesCount, 'Current year should have modules for selected track');

        // Store initial counts for later comparison
        $initialPrevCount = $prevModulesCount;
        $initialCurrCount = $currModulesCount;

        // Update Track Curriculum via API (should affect CURRENT year only)
        // We will remove all modules and add just 1
        $module = Module::first();
        $coreType = ModuleType::where('type_name', 'CORE')->first();

        // Payload for update - use coreModuleIds format (not modules array)
        $payload = [
            'track_name' => $track->track_name,
            'track_code' => $track->track_code,
            'color_hex' => $track->color_hex,
            'description' => $track->description,
            'is_active' => false, // Set to false to avoid optional module validation
            'coreModuleIds' => [$module->module_id],
            'optionalModuleIds' => [],
            'confirm' => true, // Skip confirmation prompt (seeder creates student preferences)
            // We don't send year_id explicitly, controller defaults to current
        ];

        $response = $this->withToken($this->adminToken)->putJson("/api/tracks/{$trackId}", $payload);
        $response->assertStatus(200);

        // Check DB for Current Year
        $newCurrCount = DB::table('track_modules')
            ->where('track_id', $trackId)
            ->where('year_id', $this->currentYearId)
            ->count();
        $this->assertEquals(1, $newCurrCount, 'Current year curriculum should have exactly 1 module after update');

        // Check DB for Previous Year (SHOULD BE UNCHANGED)
        $newPrevCount = DB::table('track_modules')
            ->where('track_id', $trackId)
            ->where('year_id', $this->previousYearId)
            ->count();
        $this->assertEquals($initialPrevCount, $newPrevCount, 'Previous year curriculum should remain unchanged');
    }

    /** @test */
    public function test_soft_delete_module_flow()
    {
        $module = Module::factory()->create(['is_active' => true]);

        // Soft delete
        $module->delete();

        // Check DB
        $this->assertSoftDeleted('modules', ['module_id' => $module->module_id]);

        // Verify excluding from normal queries
        $this->assertNull(Module::find($module->module_id));

        // Verify including withTrashed
        $this->assertNotNull(Module::withTrashed()->find($module->module_id));
    }

    /** @test */
    public function test_viewing_track_modules_for_specific_year()
    {
        // Pick a track that has modules in both years
        // First, verify modules exist for previous year
        $prevYearModulesCount = DB::table('track_modules')
            ->where('year_id', $this->previousYearId)
            ->count();
        $this->assertGreaterThan(0, $prevYearModulesCount, 'Seeder should create modules for previous year');

        // Get any track that has modules in the previous year
        $trackWithModules = DB::table('track_modules')
            ->where('year_id', $this->previousYearId)
            ->select('track_id')
            ->distinct()
            ->first();

        $this->assertNotNull($trackWithModules, 'Should find at least one track with modules in previous year');
        $track = Track::find($trackWithModules->track_id);
        $this->assertNotNull($track, 'Track should exist');

        // Request with specific year_id (Previous Year)
        $response = $this->withToken($this->adminToken)->getJson("/api/tracks/{$track->track_id}?year_id={$this->previousYearId}");

        $response->assertStatus(200);

        // How to verify?
        // We can verify that the returned data corresponds to previous year if we modified current year.
        // Let's modify current year first (as per test case above)

        // 1. Modify Current Year - use coreModuleIds format (not modules array)
        $module = Module::first();
        $updatePayload = [
            'track_name' => $track->track_name,
            'track_code' => $track->track_code,
            'color_hex' => $track->color_hex ?? '#000000',
            'description' => $track->description,
            'is_active' => false, // Set to false to avoid optional module validation
            'coreModuleIds' => [$module->module_id],
            'optionalModuleIds' => [],
            'confirm' => true, // Skip confirmation prompt (seeder creates student preferences)
        ];
        $updateResponse = $this->withToken($this->adminToken)->putJson("/api/tracks/{$track->track_id}", $updatePayload);
        $updateResponse->assertStatus(200);

        // 2. Fetch Current Year (implicit)
        $resCurrent = $this->withToken($this->adminToken)->getJson("/api/tracks/{$track->track_id}");
        // TrackController returns core_modules and optional_modules separate
        $currentModulesCount = count($resCurrent->json('data.core_modules')) + count($resCurrent->json('data.optional_modules'));
        $this->assertEquals(1, $currentModulesCount, 'Current year should show 1 module via API');

        // 3. Fetch Previous Year (explicit) - Should have original count (not affected by current year modification)
        $resPrev = $this->withToken($this->adminToken)->getJson("/api/tracks/{$track->track_id}?year_id={$this->previousYearId}");
        $prevModulesCountAPI = count($resPrev->json('data.core_modules')) + count($resPrev->json('data.optional_modules'));

        // Previous year should have more than 1 module (original count from seeder)
        // It should NOT be affected by the current year modification
        $this->assertGreaterThan(1, $prevModulesCountAPI, 'Previous year should show original module count (not affected by current year changes)');
    }
}
