<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AcademicYearTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected function setUp(): void
    {
        parent::setUp();

        // Seed initial academic year (via migration or seeder manually if RefreshDatabase wipes it)
        // RefreshDatabase wipes DB, but we need at least one year as per migration logic?
        // Actually, migration 2025_10_24 inserts one.

        // Create Admin User
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);
    }

    public function test_admin_can_list_academic_years()
    {
        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/academic-years');

        $response->assertStatus(200)
            ->assertJsonStructure([
                '*' => ['year_id', 'year_label', 'is_current'],
            ]);
    }

    public function test_admin_can_create_academic_year()
    {
        $data = [
            'year_label' => '2030/2031',
            'start_date' => '2030-09-01',
            'end_date' => '2031-06-30',
            'selection_open' => false,
            'max_modules_per_student' => 99,
        ];

        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/academic-years', $data);

        $response->assertStatus(201)
            ->assertJsonFragment(['year_label' => '2030/2031']);

        $this->assertDatabaseHas('academic_years', [
            'year_label' => '2030/2031',
            'is_current' => false, // Should be false by default
        ]);
    }

    public function test_admin_can_switch_current_year()
    {
        // Create a future year
        $futureYear = AcademicYear::create([
            'year_label' => '2040/2041',
            'start_date' => '2040-09-01',
            'end_date' => '2041-06-30',
            'is_current' => false,
        ]);

        // Verify current is roughly what we expect (from migration)
        $current = AcademicYear::where('is_current', true)->first();
        $this->assertNotNull($current);
        $this->assertNotEquals($futureYear->year_id, $current->year_id);

        // Switch to future
        $response = $this->actingAs($this->adminUser)
            ->patchJson("/api/admin/academic-years/{$futureYear->year_id}/make-current");

        $response->assertStatus(200);

        // Verify swap
        $this->assertDatabaseHas('academic_years', [
            'year_id' => $futureYear->year_id,
            'is_current' => true,
        ]);

        $this->assertDatabaseHas('academic_years', [
            'year_id' => $current->year_id,
            'is_current' => false,
        ]);
    }

    public function test_preferences_table_has_year_id()
    {
        // This test verifies our schema migration worked
        // We will insert a raw record into student_track_preferences and check year_id

        $user = User::factory()->create();
        $trackId = DB::table('tracks')->insertGetId([
            'track_name' => 'Test Track',
            'track_code' => 'T1',
            'created_at' => now(),
            // 'updated_at' column doesn't exist in migration for tracks? Let's check 2025_10_24_113051_create_tracks_table.php
            // It has 'created_at'->useCurrent(). No updated_at.
        ]);

        $currentYearId = AcademicYear::where('is_current', true)->value('year_id');

        // Insert preference via DB query to ensure year_id column exists
        DB::table('student_track_preferences')->insert([
            'user_id' => $user->user_id,
            'track_id' => $trackId,
            'preference_rank' => 1,
            'status' => 'draft',
            'year_id' => $currentYearId, // This column MUST exist
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->assertDatabaseHas('student_track_preferences', [
            'user_id' => $user->user_id,
            'year_id' => $currentYearId,
        ]);
    }
}
