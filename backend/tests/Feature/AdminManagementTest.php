<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Tests\TestCase;

class AdminManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // Set a mock ENV admin for tests
        Config::set('services.google.admin_emails', 'env_admin@york.ac.uk,another_env@york.ac.uk');
    }

    /**
     * Test that non-super-admins cannot access the endpoints (students and regular admins).
     */
    public function test_non_super_admins_cannot_access_endpoints(): void
    {
        $student = User::factory()->create(['role' => 'STUDENT']);
        $admin = User::factory()->create(['role' => 'ADMIN']);
        $staff = User::factory()->create(['role' => 'STAFF']);

        foreach ([$student, $admin, $staff] as $user) {
            $response = $this->actingAs($user)->getJson('/api/admin/system-admins');
            $response->assertStatus(403);

            $response = $this->actingAs($user)->postJson('/api/admin/system-admins', [
                'email' => 'newadmin@york.ac.uk',
                'first_name' => 'New',
                'last_name' => 'Admin',
            ]);
            $response->assertStatus(403);
        }
    }

    /**
     * Test that super admins can view the list of admins/staff, and ENV admins are flagged correctly.
     */
    public function test_super_admins_can_view_admin_list_with_env_flags(): void
    {
        $superAdmin = User::factory()->create(['role' => 'SUPER_ADMIN', 'email' => 'db_admin@york.ac.uk']);
        $envAdmin = User::factory()->create(['role' => 'SUPER_ADMIN', 'email' => 'env_admin@york.ac.uk']);

        $response = $this->actingAs($superAdmin)->getJson('/api/admin/system-admins');

        $response->assertStatus(200);
        $response->assertJsonPath('data.0.is_env_admin', false); // db_admin
        $response->assertJsonPath('data.1.is_env_admin', true);  // env_admin
    }

    /**
     * Test creating a new admin and staff.
     */
    public function test_super_admin_can_promote_new_user_to_admin_or_staff(): void
    {
        $superAdmin = User::factory()->create(['role' => 'SUPER_ADMIN']);

        $response = $this->actingAs($superAdmin)->postJson('/api/admin/system-admins', [
            'email' => 'future_admin@york.ac.uk',
            'first_name' => 'Future',
            'last_name' => 'Admin',
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('users', [
            'email' => 'future_admin@york.ac.uk',
            'role' => 'ADMIN',
        ]);

        $response = $this->actingAs($superAdmin)->postJson('/api/admin/system-admins', [
            'email' => 'future_staff@york.ac.uk',
            'first_name' => 'Future',
            'last_name' => 'Staff',
            'role' => 'STAFF',
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('users', [
            'email' => 'future_staff@york.ac.uk',
            'role' => 'STAFF',
        ]);
    }

    /**
     * Test demoting an existing admin.
     */
    public function test_super_admin_can_demote_another_db_admin(): void
    {
        $superAdmin = User::factory()->create(['role' => 'SUPER_ADMIN']);
        $targetAdmin = User::factory()->create(['role' => 'ADMIN', 'email' => 'target@york.ac.uk']);

        $response = $this->actingAs($superAdmin)->deleteJson('/api/admin/system-admins/'.$targetAdmin->user_id);

        $response->assertStatus(200);
        $this->assertDatabaseHas('users', [
            'email' => 'target@york.ac.uk',
            'role' => 'STUDENT',
        ]);
    }

    /**
     * Test protections: Cannot delete self, cannot delete ENV admin
     */
    public function test_super_admin_cannot_delete_self_or_env_admin(): void
    {
        $superAdmin = User::factory()->create(['role' => 'SUPER_ADMIN', 'email' => 'super@york.ac.uk']);
        $envAdmin = User::factory()->create(['role' => 'SUPER_ADMIN', 'email' => 'env_admin@york.ac.uk']);

        // 1. Cannot delete self
        $response = $this->actingAs($superAdmin)->deleteJson('/api/admin/system-admins/'.$superAdmin->user_id);
        $response->assertStatus(403);
        $response->assertJsonPath('message', 'You cannot remove yourself.');

        // 2. Cannot delete ENV admin
        $response = $this->actingAs($superAdmin)->deleteJson('/api/admin/system-admins/'.$envAdmin->user_id);
        $response->assertStatus(403);
        $response->assertJsonPath('message', 'Cannot remove Super Admins configured in environment variables.');
    }

    /**
     * Test protections: Cannot delete last admin.
     * Env admin (not in DB) tries to delete the only admin - should be blocked.
     */
    public function test_cannot_delete_last_admin_in_db(): void
    {
        User::whereIn('role', ['ADMIN', 'SUPER_ADMIN'])->delete();

        $lastDbAdmin = User::factory()->create(['role' => 'ADMIN', 'email' => 'last_db@york.ac.uk']);
        $superAdmin = User::factory()->create(['role' => 'SUPER_ADMIN', 'email' => 'env_admin@york.ac.uk']);
        $superAdmin->delete(); // Not in DB - simulates env admin acting without being persisted

        $this->assertEquals(1, User::whereIn('role', ['ADMIN', 'SUPER_ADMIN'])->count());

        $response = $this->actingAs($superAdmin)->deleteJson('/api/admin/system-admins/'.$lastDbAdmin->user_id);

        $response->assertStatus(403);
        $response->assertJsonPath('message', 'Cannot remove the last admin from the system.');
    }
}
