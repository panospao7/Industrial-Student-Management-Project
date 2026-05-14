<?php

namespace Tests\Feature;

use App\Models\Module;
use App\Models\ModuleType;
use App\Models\StudentTrackPreference;
use App\Models\Track;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class FormConfigurationSelectionRulesTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected $studentUser;

    protected $track;

    protected $optionalModules = [];

    protected $coreType;

    protected $optionalType;

    protected $currentYearId;

    protected function setUp(): void
    {
        parent::setUp();

        // Create current academic year (check if exists first like other tests)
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

        // Create admin user
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);

        // Create student user
        $this->studentUser = User::factory()->create(['role' => 'STUDENT']);

        // Add student to intake
        DB::table('intake_students')->insert([
            'user_id' => $this->studentUser->user_id,
            'year_id' => $this->currentYearId,
            'email' => $this->studentUser->email,
            'email_canonical' => $this->studentUser->email,
            'is_active' => true,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Create module types
        $this->coreType = ModuleType::firstOrCreate(['type_name' => 'CORE'], ['type_description' => 'Core']);
        $this->optionalType = ModuleType::firstOrCreate(['type_name' => 'OPTIONAL'], ['type_description' => 'Optional']);

        // Create track
        $this->track = Track::create([
            'track_name' => 'Test Track',
            'track_code' => 'TEST01',
            'is_active' => true,
        ]);

        // Create 4 optional modules
        for ($i = 1; $i <= 4; $i++) {
            $module = Module::create([
                'module_code' => "OPT$i",
                'module_name' => "Optional Module $i",
                'is_active' => true,
            ]);
            $this->optionalModules[] = $module;

            // Attach as optional, selectable
            $this->track->modules()->attach($module->module_id, [
                'module_type_id' => $this->optionalType->type_id,
                'semester' => 'SEMESTER_1',
                'is_selectable' => true,
                'year_id' => $this->currentYearId,
            ]);
        }

        // Set initial min_required to 2
        DB::table('track_selection_rules')->insert([
            'track_id' => $this->track->track_id,
            'year_id' => $this->currentYearId,
            'selection_group' => 1,
            'min_required' => 2,
            'rule_description' => 'Select at least 2 optional modules',
        ]);

        // Seed system configuration
        DB::table('system_configuration')->insertOrIgnore([
            ['config_key' => 'enrollment_status', 'config_value' => 'open'],
        ]);
    }

    public function test_can_set_min_required_within_available_limit()
    {
        $payload = [
            'modules' => [],
            'min_required' => 3,
        ];

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/form-config/tracks/{$this->track->track_id}/draft", $payload);

        $response->assertStatus(200);

        // Verify rule was updated
        $rule = DB::table('track_selection_rules')
            ->where('track_id', $this->track->track_id)
            ->where('year_id', $this->currentYearId)
            ->first();

        $this->assertEquals(3, $rule->min_required);
    }

    public function test_cannot_set_min_required_above_available_optionals()
    {
        // Only 4 optionals available, try to set 5
        $payload = [
            'modules' => [],
            'min_required' => 5,
        ];

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/form-config/tracks/{$this->track->track_id}/draft", $payload);

        $response->assertStatus(422);
        $response->assertJsonFragment([
            'success' => false,
        ]);
    }

    public function test_cannot_increase_min_required_when_students_have_submitted()
    {
        // Create a submitted preference for this student (both track and module preferences)
        StudentTrackPreference::create([
            'user_id' => $this->studentUser->user_id,
            'track_id' => $this->track->track_id,
            'year_id' => $this->currentYearId,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);

        // Also need module preferences - create at least one module preference
        DB::table('student_module_preferences')->insert([
            'user_id' => $this->studentUser->user_id,
            'track_id' => $this->track->track_id,
            'module_id' => $this->optionalModules[0]->module_id,
            'year_id' => $this->currentYearId,
            'category' => 'mandatory',
            'preference_rank' => 1,
            'status' => 'submitted',
        ]);

        // Try to increase min_required from 2 to 3
        $payload = [
            'modules' => [],
            'min_required' => 3,
        ];

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/form-config/tracks/{$this->track->track_id}/draft", $payload);

        // Should fail with 422 because students have submitted
        $response->assertStatus(422);
        $response->assertJsonFragment(['success' => false]);
    }

    public function test_can_decrease_min_required_when_students_have_submitted()
    {
        // Create a submitted preference
        StudentTrackPreference::create([
            'user_id' => $this->studentUser->user_id,
            'track_id' => $this->track->track_id,
            'year_id' => $this->currentYearId,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);

        // Decrease min_required from 2 to 1 should work
        $payload = [
            'modules' => [],
            'min_required' => 1,
        ];

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/form-config/tracks/{$this->track->track_id}/draft", $payload);

        $response->assertStatus(200);
    }

    public function test_draft_selectable_modules_count_towards_validation()
    {
        // Start with only 2 selectable
        DB::table('track_modules')
            ->where('track_id', $this->track->track_id)
            ->where('module_id', $this->optionalModules[2]->module_id)
            ->update(['is_selectable' => false]);
        DB::table('track_modules')
            ->where('track_id', $this->track->track_id)
            ->where('module_id', $this->optionalModules[3]->module_id)
            ->update(['is_selectable' => false]);

        // Only 2 available, should allow min_required = 2
        $payload = [
            'modules' => [],
            'min_required' => 2,
        ];

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/form-config/tracks/{$this->track->track_id}/draft", $payload);

        $response->assertStatus(200);

        // Now simulate making 2 more selectable in the draft
        $draftModules = [
            ['module_id' => $this->optionalModules[0]->module_id, 'is_selectable' => true],
            ['module_id' => $this->optionalModules[1]->module_id, 'is_selectable' => true],
            ['module_id' => $this->optionalModules[2]->module_id, 'is_selectable' => true], // Newly selectable in draft
            ['module_id' => $this->optionalModules[3]->module_id, 'is_selectable' => true], // Newly selectable in draft
        ];

        $payload = [
            'modules' => $draftModules,
            'min_required' => 4,
        ];

        // Should succeed because draft makes 4 selectable
        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/form-config/tracks/{$this->track->track_id}/draft", $payload);

        $response->assertStatus(200);
    }

    public function test_selection_rules_included_in_form_config_response()
    {
        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/form-config/all-tracks');

        $response->assertStatus(200);

        $trackData = collect($response->json('data'))->firstWhere('track_id', $this->track->track_id);

        $this->assertNotNull($trackData['selection_rules']);
        $this->assertEquals(2, $trackData['selection_rules'][0]['min_required']);
    }

    public function test_update_selection_rule_endpoint()
    {
        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/form-config/tracks/{$this->track->track_id}/selection-rule", [
                'min_required' => 3,
                'selection_group' => 1,
            ]);

        $response->assertStatus(200);

        $rule = DB::table('track_selection_rules')
            ->where('track_id', $this->track->track_id)
            ->where('year_id', $this->currentYearId)
            ->first();

        $this->assertEquals(3, $rule->min_required);
    }

    public function test_validate_for_open_checks_min_required()
    {
        // Set min_required higher than available
        DB::table('track_selection_rules')
            ->where('track_id', $this->track->track_id)
            ->update(['min_required' => 10]);

        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/form-config/validate-for-open');

        $response->assertStatus(200);
        $response->assertJsonFragment(['can_open' => false]);

        $errors = $response->json('errors');
        $this->assertNotEmpty($errors);
    }
}
