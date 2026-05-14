<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\Module;
use App\Models\ModuleType;
use App\Models\Track;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Tests for the confirmed Modules CRUD bug fixes.
 *
 * Bug M1: UpdateModuleRequest missing FULL_YEAR in semester validation.
 * Bug M2: index() trackModules eager loading not filtered by year_id.
 * Bug M3: store() and update() track assignments outside DB transaction.
 */
class ModulesCrudBugFixTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected $adminToken;

    protected $currentYear;

    protected function setUp(): void
    {
        parent::setUp();

        $this->currentYear = AcademicYear::where('is_current', true)->first();
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);
        $this->adminToken = $this->adminUser->createToken('test-token')->plainTextToken;
    }

    /**
     * Helper to create a track since no TrackFactory exists.
     */
    private function createTrack(array $overrides = []): Track
    {
        static $counter = 0;
        $counter++;

        return Track::create(array_merge([
            'track_name' => "Test Track {$counter}",
            'track_code' => "TT{$counter}",
            'is_active' => true,
        ], $overrides));
    }

    // ──────────────────────────────────────────────────────────────
    // Bug M1: FULL_YEAR semester allowed in store but rejected in update
    // ──────────────────────────────────────────────────────────────

    /**
     * Creating a module with FULL_YEAR semester should succeed.
     */
    public function test_store_accepts_full_year_semester()
    {
        $response = $this->withToken($this->adminToken)->postJson('/api/modules', [
            'module_code' => 'FY001',
            'module_name' => 'Full Year Module',
            'credits' => 20,
            'semester' => 'FULL_YEAR',
            'is_active' => false,
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('modules', [
            'module_code' => 'FY001',
            'semester' => 'FULL_YEAR',
        ]);
    }

    /**
     * Updating a module to FULL_YEAR semester should succeed (was rejected before fix).
     */
    public function test_update_accepts_full_year_semester()
    {
        $module = Module::factory()->create([
            'semester' => 'SEMESTER_1',
        ]);

        $response = $this->withToken($this->adminToken)->putJson("/api/modules/{$module->module_id}", [
            'module_code' => $module->module_code,
            'module_name' => $module->module_name,
            'credits' => $module->credits,
            'semester' => 'FULL_YEAR',
        ]);

        $response->assertStatus(200);
        $module->refresh();
        $this->assertEquals('FULL_YEAR', $module->semester);
    }

    /**
     * A module created with FULL_YEAR can be updated without changing semester.
     */
    public function test_update_preserves_full_year_semester()
    {
        $module = Module::factory()->create([
            'semester' => 'FULL_YEAR',
        ]);

        $response = $this->withToken($this->adminToken)->putJson("/api/modules/{$module->module_id}", [
            'module_code' => $module->module_code,
            'module_name' => 'Updated Name',
            'credits' => $module->credits,
            'semester' => 'FULL_YEAR',
        ]);

        $response->assertStatus(200);
        $module->refresh();
        $this->assertEquals('FULL_YEAR', $module->semester);
        $this->assertEquals('Updated Name', $module->module_name);
    }

    // ──────────────────────────────────────────────────────────────
    // Bug M2: index() trackModules not scoped by year_id
    // ──────────────────────────────────────────────────────────────

    /**
     * Module listing should show track assignments for current year only.
     */
    public function test_index_returns_track_assignments_for_current_year_only()
    {
        // Create a second year
        $otherYear = AcademicYear::create([
            'year_label' => '2099/2100',
            'start_date' => '2099-09-01',
            'end_date' => '2100-08-31',
            'is_current' => false,
        ]);

        $track = $this->createTrack();
        $module = Module::factory()->create(['is_active' => true]);
        $commonTypeId = ModuleType::where('type_name', 'COMMON_ALL')->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', 'OPTIONAL')->value('type_id');

        // Assign module as COMMON_ALL for the OTHER (non-current) year
        DB::table('track_modules')->insert([
            'track_id' => $track->track_id,
            'module_id' => $module->module_id,
            'module_type_id' => $commonTypeId,
            'year_id' => $otherYear->year_id,
        ]);

        // Assign module as OPTIONAL for the CURRENT year
        DB::table('track_modules')->insert([
            'track_id' => $track->track_id,
            'module_id' => $module->module_id,
            'module_type_id' => $optionalTypeId,
            'year_id' => $this->currentYear->year_id,
        ]);

        $response = $this->withToken($this->adminToken)->getJson('/api/modules?status=all');
        $response->assertStatus(200);

        $data = collect($response->json('data'));
        $moduleData = $data->firstWhere('module_id', $module->module_id);

        $this->assertNotNull($moduleData);
        // Should NOT be marked as COMMON_ALL (that's only in the other year)
        $this->assertFalse($moduleData['is_common_all']);
        // Should show the current year's track assignment
        $this->assertContains($track->track_id, $moduleData['assigned_track_ids']);
    }

    /**
     * Module with no assignments in current year should show empty assignments
     * even if it has assignments in another year.
     */
    public function test_index_shows_no_assignments_when_only_other_year_has_them()
    {
        $otherYear = AcademicYear::create([
            'year_label' => '2099/2100',
            'start_date' => '2099-09-01',
            'end_date' => '2100-08-31',
            'is_current' => false,
        ]);

        $track = $this->createTrack();
        $module = Module::factory()->create(['is_active' => true]);
        $optionalTypeId = ModuleType::where('type_name', 'OPTIONAL')->value('type_id');

        // Only assign module for the OTHER year
        DB::table('track_modules')->insert([
            'track_id' => $track->track_id,
            'module_id' => $module->module_id,
            'module_type_id' => $optionalTypeId,
            'year_id' => $otherYear->year_id,
        ]);

        $response = $this->withToken($this->adminToken)->getJson('/api/modules?status=all');
        $response->assertStatus(200);

        $data = collect($response->json('data'));
        $moduleData = $data->firstWhere('module_id', $module->module_id);

        $this->assertNotNull($moduleData);
        $this->assertFalse($moduleData['is_common_all']);
        $this->assertEmpty($moduleData['assigned_track_ids']);
    }

    // ──────────────────────────────────────────────────────────────
    // Bug M3: store/update track assignments atomicity
    // ──────────────────────────────────────────────────────────────

    /**
     * Creating a module with track assignments should create both module and
     * track_modules records atomically.
     */
    public function test_store_creates_module_and_track_assignments_atomically()
    {
        $track = $this->createTrack();

        $response = $this->withToken($this->adminToken)->postJson('/api/modules', [
            'module_code' => 'ATOM01',
            'module_name' => 'Atomic Module',
            'credits' => 15,
            'is_active' => false,
            'trackIds' => [$track->track_id],
        ]);

        $response->assertStatus(201);
        $moduleId = $response->json('data.module_id');

        // Verify both module and track assignment exist
        $this->assertDatabaseHas('modules', ['module_id' => $moduleId]);
        $this->assertDatabaseHas('track_modules', [
            'module_id' => $moduleId,
            'track_id' => $track->track_id,
            'year_id' => $this->currentYear->year_id,
        ]);
    }

    /**
     * Updating a module with track assignment changes should apply both
     * module changes and assignment changes atomically.
     */
    public function test_update_applies_module_and_track_assignments_atomically()
    {
        $track1 = $this->createTrack(['track_name' => 'Track Alpha', 'track_code' => 'TA']);
        $track2 = $this->createTrack(['track_name' => 'Track Beta', 'track_code' => 'TB']);
        $module = Module::factory()->create(['is_active' => true]);
        $optionalTypeId = ModuleType::where('type_name', 'OPTIONAL')->value('type_id');

        // Give module initial assignment to track1
        DB::table('track_modules')->insert([
            'track_id' => $track1->track_id,
            'module_id' => $module->module_id,
            'module_type_id' => $optionalTypeId,
            'year_id' => $this->currentYear->year_id,
        ]);

        // Update module name AND reassign to track2
        $response = $this->withToken($this->adminToken)->putJson("/api/modules/{$module->module_id}", [
            'module_code' => $module->module_code,
            'module_name' => 'Atomically Updated',
            'credits' => $module->credits,
            'trackIds' => [$track2->track_id],
        ]);

        $response->assertStatus(200);
        $module->refresh();

        // Module name should be updated
        $this->assertEquals('Atomically Updated', $module->module_name);

        // Track assignment should have changed from track1 to track2
        $this->assertDatabaseMissing('track_modules', [
            'module_id' => $module->module_id,
            'track_id' => $track1->track_id,
            'year_id' => $this->currentYear->year_id,
        ]);
        $this->assertDatabaseHas('track_modules', [
            'module_id' => $module->module_id,
            'track_id' => $track2->track_id,
            'year_id' => $this->currentYear->year_id,
        ]);
    }

    /**
     * Creating a module as COMMON_ALL should assign it to all tracks atomically.
     */
    public function test_store_common_all_assigns_to_all_tracks()
    {
        $track1 = $this->createTrack(['track_name' => 'CA Track 1', 'track_code' => 'CT1']);
        $track2 = $this->createTrack(['track_name' => 'CA Track 2', 'track_code' => 'CT2']);

        $response = $this->withToken($this->adminToken)->postJson('/api/modules', [
            'module_code' => 'CA001',
            'module_name' => 'Common All Module',
            'credits' => 10,
            'is_active' => false,
            'isCommonAll' => true,
        ]);

        $response->assertStatus(201);
        $moduleId = $response->json('data.module_id');
        $commonTypeId = ModuleType::where('type_name', 'COMMON_ALL')->value('type_id');

        // Should be assigned to both tracks as COMMON_ALL
        $this->assertDatabaseHas('track_modules', [
            'module_id' => $moduleId,
            'track_id' => $track1->track_id,
            'module_type_id' => $commonTypeId,
            'year_id' => $this->currentYear->year_id,
        ]);
        $this->assertDatabaseHas('track_modules', [
            'module_id' => $moduleId,
            'track_id' => $track2->track_id,
            'module_type_id' => $commonTypeId,
            'year_id' => $this->currentYear->year_id,
        ]);
    }
}
