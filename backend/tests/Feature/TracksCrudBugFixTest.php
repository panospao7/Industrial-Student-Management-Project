<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\Module;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Tests for the confirmed Tracks CRUD bug fix.
 *
 * Bug T1: Missing track_name uniqueness validation in StoreTrackRequest and UpdateTrackRequest.
 *          Duplicate names caused a 500 error instead of a clean 422 validation error.
 */
class TracksCrudBugFixTest extends TestCase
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
     * Creating a track with a duplicate name should return 422, not 500.
     */
    public function test_store_rejects_duplicate_track_name()
    {
        $coreModule = Module::factory()->create();

        // Create first track
        $response = $this->withToken($this->adminToken)->postJson('/api/tracks', [
            'track_name' => 'UniqueTrackName',
            'track_code' => 'UTN1',
            'is_active' => false,
            'coreModuleIds' => [$coreModule->module_id],
            'optionalModuleIds' => [],
        ]);
        $response->assertStatus(201);

        // Try to create another track with the same name
        $response2 = $this->withToken($this->adminToken)->postJson('/api/tracks', [
            'track_name' => 'UniqueTrackName',
            'track_code' => 'UTN2',
            'is_active' => false,
            'coreModuleIds' => [$coreModule->module_id],
            'optionalModuleIds' => [],
        ]);

        // Should get 422 validation error, not 500
        $response2->assertStatus(422);
        $response2->assertJsonValidationErrors('track_name');
    }

    /**
     * Updating a track to use another track's name should return 422.
     */
    public function test_update_rejects_duplicate_track_name()
    {
        $coreModule = Module::factory()->create();

        // Create two tracks
        $response1 = $this->withToken($this->adminToken)->postJson('/api/tracks', [
            'track_name' => 'TrackAlpha',
            'track_code' => 'TA1',
            'is_active' => false,
            'coreModuleIds' => [$coreModule->module_id],
            'optionalModuleIds' => [],
        ]);
        $response1->assertStatus(201);

        $response2 = $this->withToken($this->adminToken)->postJson('/api/tracks', [
            'track_name' => 'TrackBeta',
            'track_code' => 'TB1',
            'is_active' => false,
            'coreModuleIds' => [$coreModule->module_id],
            'optionalModuleIds' => [],
        ]);
        $response2->assertStatus(201);
        $trackBetaId = $response2->json('data.track_id');

        // Try to update TrackBeta to have TrackAlpha's name
        $updateResponse = $this->withToken($this->adminToken)->putJson("/api/tracks/{$trackBetaId}?confirm=true", [
            'track_name' => 'TrackAlpha',
            'track_code' => 'TB1',
            'is_active' => false,
            'coreModuleIds' => [$coreModule->module_id],
            'optionalModuleIds' => [],
        ]);

        $updateResponse->assertStatus(422);
        $updateResponse->assertJsonValidationErrors('track_name');
    }

    /**
     * Updating a track to keep its own name should succeed.
     */
    public function test_update_allows_keeping_same_track_name()
    {
        $coreModule = Module::factory()->create();

        $response = $this->withToken($this->adminToken)->postJson('/api/tracks', [
            'track_name' => 'KeepMyName',
            'track_code' => 'KMN1',
            'is_active' => false,
            'coreModuleIds' => [$coreModule->module_id],
            'optionalModuleIds' => [],
        ]);
        $response->assertStatus(201);
        $trackId = $response->json('data.track_id');

        // Update with the same name — should succeed
        $updateResponse = $this->withToken($this->adminToken)->putJson("/api/tracks/{$trackId}?confirm=true", [
            'track_name' => 'KeepMyName',
            'track_code' => 'KMN1',
            'is_active' => false,
            'coreModuleIds' => [$coreModule->module_id],
            'optionalModuleIds' => [],
        ]);

        $updateResponse->assertStatus(200);
        $updateResponse->assertJson(['message' => 'Track updated successfully']);
    }
}
