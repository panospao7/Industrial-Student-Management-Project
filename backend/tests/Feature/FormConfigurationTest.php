<?php

namespace Tests\Feature;

use App\Models\Module;
use App\Models\ModuleType;
use App\Models\Track;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class FormConfigurationTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected $track;

    protected $coreModule;

    protected $optionalModule;

    protected $commonModule;

    protected $coreType;

    protected $optionalType;

    protected $commonType;

    protected $currentYearId;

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
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } else {
            $this->currentYearId = $current->year_id;
        }

        // Create admin user
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);

        // Create module types
        $this->coreType = ModuleType::firstOrCreate(
            ['type_name' => 'CORE'],
            ['type_description' => 'Core Module']
        );
        $this->optionalType = ModuleType::firstOrCreate(
            ['type_name' => 'OPTIONAL'],
            ['type_description' => 'Optional Module']
        );
        $this->commonType = ModuleType::firstOrCreate(
            ['type_name' => 'COMMON_ALL'],
            ['type_description' => 'Common Module'] // Should match constant if defined
        );

        // Create track
        $this->track = Track::create([
            'track_name' => 'Test Track',
            'track_code' => 'TEST01',
            'is_active' => true,
        ]);

        // Create modules
        $this->coreModule = Module::create(['module_code' => 'CORE1', 'module_name' => 'Core Module', 'is_active' => true]);
        $this->optionalModule = Module::create(['module_code' => 'OPT1', 'module_name' => 'Optional Module', 'is_active' => true]);

        // Create common module and ensure it's linked if logic requires,
        // OR simply exists if logic filters by 'common_all' type usage.
        // Wait, 'getCommonModules' queries modules linked to ANY track as COMMON_ALL?
        // Let's check logic: ->whereIn('module_id', function... from 'track_modules' where type = COMMON_ALL)
        // So I must attach it to at least one track as common? Or is there a "General" track?
        // Usually, Common Modules are attached to ALL tracks or a specific "Common to All" bucket.
        // For this test, I will attach it to the test track as common to verify retrieval.
        $this->commonModule = Module::create(['module_code' => 'COM1', 'module_name' => 'Common Module', 'is_active' => true]);

        // Attach modules to track with year_id
        $this->track->modules()->attach($this->coreModule->module_id, [
            'module_type_id' => $this->coreType->type_id,
            'semester' => 'SEMESTER_1',
            'is_selectable' => true,
            'year_id' => $this->currentYearId,
        ]);
        $this->track->modules()->attach($this->optionalModule->module_id, [
            'module_type_id' => $this->optionalType->type_id,
            'semester' => 'SEMESTER_2',
            'is_selectable' => true,
            'year_id' => $this->currentYearId,
        ]);
        // Attach Common Module to verify getCommonModules
        $this->track->modules()->attach($this->commonModule->module_id, [
            'module_type_id' => $this->commonType->type_id,
            'semester' => 'YEAR_LONG',
            'is_selectable' => true,
            'year_id' => $this->currentYearId,
        ]);

        // Seed system configuration
        DB::table('system_configuration')->insertOrIgnore([
            ['config_key' => 'enrollment_status', 'config_value' => 'closed'],
            ['config_key' => 'enrollment_closed_at', 'config_value' => null],
        ]);
    }

    public function test_admin_can_save_draft_configuration()
    {
        $payload = [
            [
                'module_id' => $this->coreModule->module_id,
                'semester' => 'SEMESTER_2', // Changed from 1
                'is_selectable' => true,
            ],
            [
                'module_id' => $this->optionalModule->module_id,
                'semester' => 'SEMESTER_1',
                'is_selectable' => false, // Changed to false
            ],
        ];

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/form-config/tracks/{$this->track->track_id}/draft", ['modules' => $payload]);

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // Verify draft saved in JSON column
        $track = $this->track->fresh();
        $this->assertNotNull($track->draft_configuration);
        $this->assertCount(2, $track->draft_configuration);
        $this->assertEquals('SEMESTER_2', $track->draft_configuration[0]['semester']);
        $this->assertEquals(false, $track->draft_configuration[1]['is_selectable']);

        // Verify Pivot is UNCHANGED
        $this->assertDatabaseHas('track_modules', [
            'track_id' => $this->track->track_id,
            'module_id' => $this->coreModule->module_id,
            'semester' => 'SEMESTER_1', // Still original
        ]);
    }

    public function test_admin_can_publish_draft_configuration()
    {
        // 1. Create a draft first
        $draftPayload = [
            [
                'module_id' => $this->coreModule->module_id,
                'semester' => 'SEMESTER_2',
                'is_selectable' => true,
            ],
        ];
        $this->track->draft_configuration = $draftPayload;
        $this->track->save();

        // 2. Publish
        $response = $this->actingAs($this->adminUser)
            ->postJson("/api/admin/form-config/tracks/{$this->track->track_id}/publish");

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // 3. Verify Changes Applied to Pivot
        $this->assertDatabaseHas('track_modules', [
            'track_id' => $this->track->track_id,
            'module_id' => $this->coreModule->module_id,
            'semester' => 'SEMESTER_2',
        ]);

        // 4. Verify Draft Cleared
        $track = $this->track->fresh();
        $this->assertNull($track->draft_configuration);
    }

    public function test_admin_cannot_publish_empty_draft()
    {
        // Ensure no draft
        $this->track->draft_configuration = null;
        $this->track->save();

        $response = $this->actingAs($this->adminUser)
            ->postJson("/api/admin/form-config/tracks/{$this->track->track_id}/publish");

        $response->assertStatus(400)
            ->assertJson(['success' => false]);
    }

    public function test_admin_can_get_common_modules()
    {
        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/form-config/common-modules');

        $response->assertStatus(200)
            ->assertJsonStructure(['data'])
            ->assertJsonFragment(['module_code' => 'COM1']);
    }

    public function test_admin_can_update_common_module_settings()
    {
        $payload = [
            'semester' => 'SEMESTER_2',
            'is_active' => false,
        ];

        // Ensure module starts differently
        $this->commonModule->update(['semester' => 'SEMESTER_1', 'is_active' => true]);

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/form-config/common-modules/{$this->commonModule->module_id}", $payload);

        $response->assertStatus(200)
            ->assertJson(['success' => true]);

        // Verify module table updated directly
        $this->assertDatabaseHas('modules', [
            'module_id' => $this->commonModule->module_id,
            'semester' => 'SEMESTER_2',
            'is_active' => 0,
        ]);
    }

    public function test_admin_can_toggle_form_status()
    {
        $response = $this->actingAs($this->adminUser)
            ->putJson('/api/admin/form-config/status', ['status' => 'open']);

        $response->assertStatus(200)
            ->assertJson(['status' => 'open']);

        $this->assertDatabaseHas('system_configuration', [
            'config_key' => 'enrollment_status',
            'config_value' => 'open',
        ]);
    }

    public function test_auto_open_fires_when_start_date_is_past()
    {
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'closed']
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_start_date'],
            ['config_value' => now()->subHour()->toDateTimeString()]
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_deadline'],
            ['config_value' => now()->addDays(7)->toDateTimeString()]
        );

        $this->artisan('enrollment:auto-transition');

        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/analytics/enrollment-status');

        $response->assertStatus(200);
        $this->assertEquals('open', $response->json('data.status'));
    }

    public function test_auto_close_fires_when_deadline_is_past()
    {
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'open']
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_deadline'],
            ['config_value' => now()->subHour()->toDateTimeString()]
        );

        $this->artisan('enrollment:auto-transition');

        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/analytics/enrollment-status');

        $response->assertStatus(200);
        $this->assertEquals('closed', $response->json('data.status'));
    }

    public function test_auto_open_does_not_refire_after_manual_close()
    {
        $startDate = now()->subHours(2)->toDateTimeString();
        $deadline = now()->addDays(7)->toDateTimeString();

        // Set up: auto-open already fired
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'open']
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_start_date'],
            ['config_value' => $startDate]
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_deadline'],
            ['config_value' => $deadline]
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_auto_open_fired'],
            ['config_value' => now()->subHour()->toDateTimeString()]
        );

        // Admin manually closes the form
        $this->actingAs($this->adminUser)
            ->putJson('/api/analytics/enrollment-status', [
                'status' => 'closed',
                'start_date' => $startDate,
                'deadline' => $deadline,
            ]);

        // Next status check should NOT auto-reopen (fired flag still set)
        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/analytics/enrollment-status');

        $response->assertStatus(200);
        $this->assertEquals('closed', $response->json('data.status'));
    }

    public function test_saving_new_dates_resets_auto_fired_flags()
    {
        $oldStart = now()->subDays(5)->toDateTimeString();
        $newStart = now()->addDay()->toDateTimeString();

        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'closed']
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_start_date'],
            ['config_value' => $oldStart]
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_auto_open_fired'],
            ['config_value' => now()->subDays(4)->toDateTimeString()]
        );

        // Admin saves new start date
        $this->actingAs($this->adminUser)
            ->putJson('/api/analytics/enrollment-status', [
                'status' => 'closed',
                'start_date' => $newStart,
                'deadline' => now()->addWeek()->toDateTimeString(),
            ]);

        // Verify the auto-open flag was cleared
        $flag = DB::table('system_configuration')
            ->where('config_key', 'enrollment_auto_open_fired')
            ->value('config_value');
        $this->assertNull($flag);
    }

    public function test_artisan_command_triggers_auto_open()
    {
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'closed']
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_start_date'],
            ['config_value' => now()->subMinute()->toDateTimeString()]
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_deadline'],
            ['config_value' => now()->addDays(7)->toDateTimeString()]
        );

        $this->artisan('enrollment:auto-transition')->assertSuccessful();

        $status = DB::table('system_configuration')->where('config_key', 'enrollment_status')->value('config_value');
        $this->assertEquals('open', $status);
    }

    public function test_auto_open_does_not_fire_when_start_date_empty()
    {
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'closed']
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_start_date'],
            ['config_value' => null]
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_deadline'],
            ['config_value' => now()->addDays(7)->toDateTimeString()]
        );

        $this->artisan('enrollment:auto-transition')->assertSuccessful();

        $status = DB::table('system_configuration')->where('config_key', 'enrollment_status')->value('config_value');
        $this->assertEquals('closed', $status);
    }

    public function test_auto_close_does_not_fire_when_deadline_empty()
    {
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'open']
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_deadline'],
            ['config_value' => null]
        );

        $this->artisan('enrollment:auto-transition')->assertSuccessful();

        $status = DB::table('system_configuration')->where('config_key', 'enrollment_status')->value('config_value');
        $this->assertEquals('open', $status);
    }

    public function test_update_enrollment_accepts_empty_string_dates_as_null()
    {
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'closed']
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_start_date'],
            ['config_value' => '2026-03-01 09:00:00']
        );
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_deadline'],
            ['config_value' => '2026-03-15 17:00:00']
        );

        $response = $this->actingAs($this->adminUser)
            ->putJson('/api/analytics/enrollment-status', [
                'status' => 'closed',
                'start_date' => '',
                'deadline' => '',
            ]);

        $response->assertStatus(200);
        $this->assertNull(DB::table('system_configuration')->where('config_key', 'enrollment_start_date')->value('config_value'));
        $this->assertNull(DB::table('system_configuration')->where('config_key', 'enrollment_deadline')->value('config_value'));
    }

    public function test_update_enrollment_accepts_datetime_local_format()
    {
        $startDate = now()->addHour()->format('Y-m-d\TH:i');
        $deadline = now()->addDays(7)->format('Y-m-d\TH:i');

        $response = $this->actingAs($this->adminUser)
            ->putJson('/api/analytics/enrollment-status', [
                'status' => 'closed',
                'start_date' => $startDate,
                'deadline' => $deadline,
            ]);

        $response->assertStatus(200);
        $storedStart = DB::table('system_configuration')->where('config_key', 'enrollment_start_date')->value('config_value');
        $storedDeadline = DB::table('system_configuration')->where('config_key', 'enrollment_deadline')->value('config_value');
        $this->assertNotNull($storedStart);
        $this->assertNotNull($storedDeadline);
    }
}
