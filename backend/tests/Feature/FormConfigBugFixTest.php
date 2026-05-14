<?php

namespace Tests\Feature;

use App\Models\Module;
use App\Models\ModuleType;
use App\Models\Track;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Tests for Form Configuration bug fixes.
 *
 * FC1: detectModuleTypeChanges() used strict !== comparison between pivot string
 *      and JSON integer for module_type_id, causing false positive type change warnings.
 *      Fixed by casting both sides to int.
 */
class FormConfigBugFixTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected $currentYearId;

    protected $track;

    protected $coreType;

    protected $optionalType;

    protected function setUp(): void
    {
        parent::setUp();

        // Create current academic year
        $current = DB::table('academic_years')->where('is_current', true)->first();
        if (! $current) {
            $this->currentYearId = DB::table('academic_years')->insertGetId([
                'year_label' => '2025/2026',
                'start_date' => '2025-09-01',
                'end_date' => '2026-06-30',
                'is_current' => true,
                'selection_open' => false,
            ]);
        } else {
            $this->currentYearId = $current->year_id;
        }

        // Create admin user
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);

        // Get module types (seeded by migration)
        $this->coreType = ModuleType::where('type_name', 'CORE')->first();
        $this->optionalType = ModuleType::where('type_name', 'OPTIONAL')->first();

        // Create track
        $this->track = Track::create([
            'track_name' => 'FC Test Track',
            'track_code' => 'FCT01',
            'is_active' => true,
        ]);

        // Seed system configuration
        DB::table('system_configuration')->insertOrIgnore([
            ['config_key' => 'enrollment_status', 'config_value' => 'open'],
            ['config_key' => 'enrollment_closed_at', 'config_value' => null],
        ]);
    }

    /**
     * FC1: Publishing a draft where module_type_id hasn't changed should NOT
     * generate false positive type change warnings. Before the fix, strict
     * comparison (string !== int) caused every module with module_type_id in
     * the draft to appear as a type change.
     */
    public function test_publish_does_not_generate_false_type_change_warnings()
    {
        // Create modules
        $coreModule = Module::factory()->create([
            'module_code' => 'FC_CORE1',
            'module_name' => 'FC Core Module',
            'is_active' => true,
        ]);
        $optionalModule = Module::factory()->create([
            'module_code' => 'FC_OPT1',
            'module_name' => 'FC Optional Module',
            'is_active' => true,
        ]);

        // Attach modules to track
        $this->track->modules()->attach($coreModule->module_id, [
            'module_type_id' => $this->coreType->type_id,
            'semester' => 'SEMESTER_1',
            'is_selectable' => true,
            'year_id' => $this->currentYearId,
        ]);
        $this->track->modules()->attach($optionalModule->module_id, [
            'module_type_id' => $this->optionalType->type_id,
            'semester' => 'SEMESTER_2',
            'is_selectable' => true,
            'year_id' => $this->currentYearId,
        ]);

        // Create a draft that includes module_type_id (same as published)
        // The module_type_id values here are PHP integers from the model,
        // simulating what JSON decode produces
        $draft = [
            [
                'module_id' => $coreModule->module_id,
                'module_type_id' => $this->coreType->type_id, // int from PHP
                'semester' => 'SEMESTER_2', // change semester only
                'is_selectable' => true,
            ],
            [
                'module_id' => $optionalModule->module_id,
                'module_type_id' => $this->optionalType->type_id, // int from PHP
                'semester' => 'SEMESTER_1', // change semester only
                'is_selectable' => true,
            ],
        ];

        $this->track->draft_configuration = $draft;
        $this->track->save();

        // Also create a submitted preference so warnings block would be entered
        $studentUser = User::factory()->create(['role' => 'STUDENT']);
        DB::table('intake_students')->insert([
            'year_id' => $this->currentYearId,
            'email' => $studentUser->email,
            'email_canonical' => strtolower($studentUser->email),
            'user_id' => $studentUser->user_id,
            'is_active' => true,
        ]);
        DB::table('student_track_preferences')->insert([
            'user_id' => $studentUser->user_id,
            'track_id' => $this->track->track_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'year_id' => $this->currentYearId,
        ]);

        // Publish the draft
        $response = $this->actingAs($this->adminUser)
            ->postJson("/api/admin/form-config/tracks/{$this->track->track_id}/publish");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // The warnings array should be empty because types didn't actually change
        $warnings = $response->json('warnings');
        $this->assertEmpty($warnings, 'Expected no warnings when module_type_id has not changed, but got: '.json_encode($warnings));

        // Verify the semester changes were applied
        $this->assertDatabaseHas('track_modules', [
            'track_id' => $this->track->track_id,
            'module_id' => $coreModule->module_id,
            'semester' => 'SEMESTER_2',
        ]);
    }

    /**
     * FC1: Publishing a draft where module_type_id HAS genuinely changed
     * should still produce a warning (when form is open or submissions exist).
     */
    public function test_publish_generates_warnings_for_real_type_changes()
    {
        // Create a core module
        $coreModule = Module::factory()->create([
            'module_code' => 'FC_CORE2',
            'module_name' => 'FC Core Module 2',
            'is_active' => true,
        ]);

        // Attach as CORE
        $this->track->modules()->attach($coreModule->module_id, [
            'module_type_id' => $this->coreType->type_id,
            'semester' => 'SEMESTER_1',
            'is_selectable' => true,
            'year_id' => $this->currentYearId,
        ]);

        // Draft changes it to OPTIONAL (a genuine type change)
        $draft = [
            [
                'module_id' => $coreModule->module_id,
                'module_type_id' => $this->optionalType->type_id, // different type!
                'semester' => 'SEMESTER_1',
                'is_selectable' => true,
            ],
        ];

        $this->track->draft_configuration = $draft;
        $this->track->save();

        // Create a submitted preference so warnings are triggered
        $studentUser = User::factory()->create(['role' => 'STUDENT']);
        DB::table('intake_students')->insert([
            'year_id' => $this->currentYearId,
            'email' => $studentUser->email,
            'email_canonical' => strtolower($studentUser->email),
            'user_id' => $studentUser->user_id,
            'is_active' => true,
        ]);
        DB::table('student_track_preferences')->insert([
            'user_id' => $studentUser->user_id,
            'track_id' => $this->track->track_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'year_id' => $this->currentYearId,
        ]);

        // Publish the draft
        $response = $this->actingAs($this->adminUser)
            ->postJson("/api/admin/form-config/tracks/{$this->track->track_id}/publish");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // Should have warnings for the genuine type change
        $warnings = $response->json('warnings');
        $this->assertNotEmpty($warnings, 'Expected warnings for genuine type change');
        $this->assertEquals('module_type_change', $warnings[0]['type']);
        $this->assertCount(1, $warnings[0]['changes']);
        $this->assertEquals($coreModule->module_id, $warnings[0]['changes'][0]['module_id']);
    }

    /**
     * Test that discard draft works correctly (untested in existing suite).
     */
    public function test_admin_can_discard_draft()
    {
        // Create a module and attach it
        $module = Module::factory()->create([
            'module_code' => 'FC_DISC1',
            'module_name' => 'FC Discard Module',
            'is_active' => true,
        ]);
        $this->track->modules()->attach($module->module_id, [
            'module_type_id' => $this->coreType->type_id,
            'semester' => 'SEMESTER_1',
            'is_selectable' => true,
            'year_id' => $this->currentYearId,
        ]);

        // Save a draft
        $this->track->draft_configuration = [
            ['module_id' => $module->module_id, 'semester' => 'SEMESTER_2', 'is_selectable' => false],
        ];
        $this->track->save();
        $this->assertNotNull($this->track->fresh()->draft_configuration);

        // Discard the draft
        $response = $this->actingAs($this->adminUser)
            ->deleteJson("/api/admin/form-config/tracks/{$this->track->track_id}/draft");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // Draft should be null
        $this->assertNull($this->track->fresh()->draft_configuration);

        // Published config should be unchanged
        $this->assertDatabaseHas('track_modules', [
            'track_id' => $this->track->track_id,
            'module_id' => $module->module_id,
            'semester' => 'SEMESTER_1', // still original
            'is_selectable' => true, // still original
        ]);
    }

    /**
     * Test that discarding a non-existent draft returns 400.
     */
    public function test_discard_draft_returns_400_when_no_draft_exists()
    {
        $this->track->draft_configuration = null;
        $this->track->save();

        $response = $this->actingAs($this->adminUser)
            ->deleteJson("/api/admin/form-config/tracks/{$this->track->track_id}/draft");

        $response->assertStatus(400)
            ->assertJson(['success' => false]);
    }
}
