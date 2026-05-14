<?php

namespace Tests\Feature;

use App\Models\Module;
use App\Models\ModuleType;
use App\Models\Track;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TrackApiTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected $adminToken;

    protected function setUp(): void
    {
        parent::setUp();

        // Create admin user and token for API authentication
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);
        $this->adminToken = $this->adminUser->createToken('test-token')->plainTextToken;
    }

    public function test_can_get_all_modules_excluding_common(): void
    {
        // Create module types
        $coreType = ModuleType::firstOrCreate(
            ['type_name' => 'CORE'],
            ['description' => 'Core module']
        );
        $optionalType = ModuleType::firstOrCreate(
            ['type_name' => 'OPTIONAL'],
            ['description' => 'Optional module']
        );
        $commonType = ModuleType::firstOrCreate(
            ['type_name' => 'COMMON_ALL'],
            ['description' => 'Common to all']
        );

        // Create some modules
        $module1 = Module::create([
            'module_code' => 'M001',
            'module_name' => 'Test Module 1',
            'credits' => 15,
            'semester' => 'FLEXIBLE',
            'is_active' => true,
            'created_at' => now(),
        ]);

        $module2 = Module::create([
            'module_code' => 'M002',
            'module_name' => 'Test Module 2',
            'credits' => 10,
            'semester' => 'SEMESTER_1',
            'is_active' => true,
            'created_at' => now(),
        ]);

        $response = $this->withToken($this->adminToken)->getJson('/api/modules?excludeCommon=true');

        $response->assertStatus(200)
            ->assertJsonStructure(['data' => []]);
    }

    public function test_can_create_track_with_modules(): void
    {
        // Create module types
        $coreType = ModuleType::firstOrCreate(
            ['type_name' => 'CORE'],
            ['description' => 'Core module']
        );
        $optionalType = ModuleType::firstOrCreate(
            ['type_name' => 'OPTIONAL'],
            ['description' => 'Optional module']
        );

        // Create modules
        $coreModule = Module::create([
            'module_code' => 'CORE001',
            'module_name' => 'Core Module',
            'credits' => 15,
            'semester' => 'FLEXIBLE',
            'is_active' => true,
            'created_at' => now(),
        ]);

        $optModule1 = Module::create([
            'module_code' => 'OPT001',
            'module_name' => 'Optional Module 1',
            'credits' => 10,
            'semester' => 'FLEXIBLE',
            'is_active' => true,
            'created_at' => now(),
        ]);

        $optModule2 = Module::create([
            'module_code' => 'OPT002',
            'module_name' => 'Optional Module 2',
            'credits' => 10,
            'semester' => 'FLEXIBLE',
            'is_active' => true,
            'created_at' => now(),
        ]);

        $trackData = [
            'track_name' => 'Test Track',
            'track_code' => 'TEST001',
            'description' => 'Test description',
            'color_hex' => '#FF5733',
            'is_active' => false, // Draft
            'coreModuleIds' => [$coreModule->module_id],
            'optionalModuleIds' => [$optModule1->module_id, $optModule2->module_id],
            'optionalModulesMinRequired' => 1,
        ];

        $response = $this->withToken($this->adminToken)->postJson('/api/tracks', $trackData);

        $response->assertStatus(201)
            ->assertJsonStructure([
                'message',
                'data' => [
                    'track_id',
                    'track_name',
                    'track_code',
                ],
            ]);

        // Verify track was created
        $this->assertDatabaseHas('tracks', [
            'track_code' => 'TEST001',
            'track_name' => 'Test Track',
            'is_active' => false,
        ]);

        // Verify track_modules pivot entries
        $track = Track::where('track_code', 'TEST001')->first();
        $this->assertNotNull($track);

        // Check core module link
        $coreLinked = \DB::table('track_modules')
            ->where('track_id', $track->track_id)
            ->where('module_id', $coreModule->module_id)
            ->where('module_type_id', $coreType->type_id)
            ->exists();
        $this->assertTrue($coreLinked);

        // Check optional modules links
        $optLinked = \DB::table('track_modules')
            ->where('track_id', $track->track_id)
            ->where('module_id', $optModule1->module_id)
            ->where('module_type_id', $optionalType->type_id)
            ->exists();
        $this->assertTrue($optLinked);

        // Check selection rule
        $rule = \DB::table('track_selection_rules')
            ->where('track_id', $track->track_id)
            ->where('selection_group', 1)
            ->first();
        $this->assertNotNull($rule);
        $this->assertEquals(1, $rule->min_required);
    }

    public function test_can_list_archived_tracks(): void
    {
        $track = Track::create([
            'track_name' => 'Archived Track',
            'track_code' => 'ARC01',
            'is_active' => false,
        ]);
        $track->delete();

        $response = $this->withToken($this->adminToken)->getJson('/api/tracks/archived');

        $response->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonFragment(['track_code' => 'ARC01']);
    }

    public function test_can_restore_archived_track(): void
    {
        $track = Track::create([
            'track_name' => 'To Restore',
            'track_code' => 'RES01',
            'is_active' => false,
        ]);
        $trackId = $track->track_id;
        $track->delete();

        $response = $this->withToken($this->adminToken)->postJson("/api/tracks/{$trackId}/restore");

        $response->assertStatus(200);

        $this->assertDatabaseHas('tracks', [
            'track_id' => $trackId,
            'deleted_at' => null,
        ]);
    }

    public function test_restore_returns_404_for_non_archived_track(): void
    {
        $response = $this->withToken($this->adminToken)->postJson('/api/tracks/99999/restore');
        $response->assertStatus(404);
    }
}
