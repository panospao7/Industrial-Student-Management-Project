<?php

namespace Tests\Feature;

use App\Models\Track;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RbacTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Staff can read (GET) admin routes but cannot write (POST/PUT/DELETE).
     */
    public function test_staff_can_read_but_not_write(): void
    {
        $staff = User::factory()->create(['role' => 'STAFF']);

        // Staff can GET
        $response = $this->actingAs($staff)->getJson('/api/tracks');
        $response->assertStatus(200);

        $response = $this->actingAs($staff)->getJson('/api/statistics/overview');
        $response->assertStatus(200);

        // Staff cannot POST
        $response = $this->actingAs($staff)->postJson('/api/tracks', [
            'track_name' => 'Test',
            'track_code' => 'TEST',
            'description' => 'Test',
            'color_hex' => '#3b82f6',
            'is_active' => true,
        ]);
        $response->assertStatus(403);

        // Staff cannot PUT
        $track = Track::create([
            'track_name' => 'Test Track',
            'track_code' => 'TST',
            'description' => 'Test',
            'color_hex' => '#3b82f6',
            'is_active' => true,
        ]);
        $response = $this->actingAs($staff)->putJson("/api/tracks/{$track->track_id}", [
            'track_name' => 'Updated',
            'track_code' => $track->track_code,
            'description' => $track->description,
            'color_hex' => $track->color_hex,
            'is_active' => $track->is_active,
        ]);
        $response->assertStatus(403);

        // Staff cannot DELETE
        $response = $this->actingAs($staff)->deleteJson("/api/tracks/{$track->track_id}");
        $response->assertStatus(403);
    }

    /**
     * Admin can read and write (not blocked by 403).
     */
    public function test_admin_can_read_and_write(): void
    {
        $admin = User::factory()->create(['role' => 'ADMIN']);

        $response = $this->actingAs($admin)->getJson('/api/tracks');
        $response->assertStatus(200);

        // Admin is not blocked by RBAC (may get 422 validation, but not 403)
        $response = $this->actingAs($admin)->postJson('/api/tracks', [
            'track_name' => 'Admin Track',
            'track_code' => 'ADMIN',
            'description' => 'Test',
            'color_hex' => '#3b82f6',
            'is_active' => true,
        ]);
        $this->assertNotEquals(403, $response->status(), 'Admin should not be blocked by RBAC');
    }

    /**
     * Student cannot access admin routes.
     */
    public function test_student_cannot_access_admin_routes(): void
    {
        $student = User::factory()->create(['role' => 'STUDENT']);

        $response = $this->actingAs($student)->getJson('/api/tracks');
        $response->assertStatus(403);
    }
}
