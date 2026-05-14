<?php

namespace Tests\Feature;

use App\Models\ModuleType;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Tests that inactive and archived students cannot access the student page/form.
 * Active students and admins can access.
 */
class ActiveStudentAccessTest extends TestCase
{
    use RefreshDatabase;

    protected $currentYearId;

    protected $trackId;

    protected $adminToken;

    protected function setUp(): void
    {
        parent::setUp();

        $admin = User::factory()->create(['role' => 'ADMIN']);
        $this->adminToken = $admin->createToken('test-token')->plainTextToken;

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

        DB::table('system_configuration')->insertOrIgnore([
            ['config_key' => 'enrollment_status', 'config_value' => 'closed'],
            ['config_key' => 'enrollment_closed_at', 'config_value' => null],
        ]);

        $coreType = ModuleType::firstOrCreate(['type_name' => 'CORE'], ['type_description' => 'Core']);
        $optionalType = ModuleType::firstOrCreate(['type_name' => 'OPTIONAL'], ['type_description' => 'Optional']);

        $this->trackId = DB::table('tracks')->insertGetId([
            'track_name' => 'Test Track',
            'track_code' => 'TST-TRK',
            'description' => 'Track for active student tests',
            'color_hex' => '#3b82f6',
            'is_general' => false,
            'is_active' => true,
        ]);

        $coreModuleId = DB::table('modules')->insertGetId([
            'module_code' => 'TST-CORE1',
            'module_name' => 'Test Core Module',
            'credits' => 15,
            'is_active' => true,
            'created_at' => now(),
        ]);

        $optionalModuleId = DB::table('modules')->insertGetId([
            'module_code' => 'TST-OPT1',
            'module_name' => 'Test Optional Module',
            'credits' => 10,
            'is_active' => true,
            'created_at' => now(),
        ]);

        DB::table('track_modules')->insert([
            ['track_id' => $this->trackId, 'module_id' => $coreModuleId, 'year_id' => $this->currentYearId, 'module_type_id' => $coreType->type_id, 'display_order' => 1, 'is_selectable' => true],
            ['track_id' => $this->trackId, 'module_id' => $optionalModuleId, 'year_id' => $this->currentYearId, 'module_type_id' => $optionalType->type_id, 'display_order' => 2, 'is_selectable' => true],
        ]);

        DB::table('track_selection_rules')->insert([
            'track_id' => $this->trackId,
            'year_id' => $this->currentYearId,
            'min_required' => 1,
            'selection_group' => 1,
            'rule_description' => 'Select at least 1',
        ]);
    }

    protected function createStudentInIntake(bool $isActive = true, ?string $archivedAt = null): User
    {
        $userId = (string) Str::ulid();
        $user = User::factory()->create([
            'user_id' => $userId,
            'role' => 'STUDENT',
            'email' => 'active.'.Str::random(6).'@example.com',
        ]);

        DB::table('intake_students')->insert([
            'user_id' => $userId,
            'year_id' => $this->currentYearId,
            'email' => $user->email,
            'email_canonical' => strtolower($user->email),
            'is_active' => $isActive,
            'archived_at' => $archivedAt,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $user;
    }

    public function test_active_student_can_access_student_preferences(): void
    {
        $user = $this->createStudentInIntake(isActive: true);
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/student/preferences');

        $response->assertStatus(200);
    }

    public function test_active_student_can_access_student_me(): void
    {
        $user = $this->createStudentInIntake(isActive: true);
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/student/me');

        $response->assertStatus(200);
    }

    public function test_active_student_can_access_enrollment_status(): void
    {
        $user = $this->createStudentInIntake(isActive: true);
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/analytics/enrollment-status');

        $response->assertStatus(200);
    }

    public function test_inactive_student_cannot_access_student_preferences(): void
    {
        $user = $this->createStudentInIntake(isActive: false);
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/student/preferences');

        $response->assertStatus(403)
            ->assertJsonFragment(['message' => 'Your access has been suspended. Please contact your administrator if you believe this is an error.']);
    }

    public function test_inactive_student_cannot_access_student_me(): void
    {
        $user = $this->createStudentInIntake(isActive: false);
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/student/me');

        $response->assertStatus(403);
    }

    public function test_inactive_student_cannot_access_enrollment_status(): void
    {
        $user = $this->createStudentInIntake(isActive: false);
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/analytics/enrollment-status');

        $response->assertStatus(403);
    }

    public function test_inactive_student_cannot_post_preferences(): void
    {
        $user = $this->createStudentInIntake(isActive: false);
        $token = $user->createToken('test-token')->plainTextToken;

        $payload = [
            'status' => 'draft',
            'track_preferences' => [['track_id' => $this->trackId, 'preference_rank' => 1]],
            'module_preferences' => [['track_id' => $this->trackId, 'modules' => []]],
        ];

        $response = $this->withToken($token)->postJson('/api/student/preferences', $payload);

        $response->assertStatus(403);
    }

    public function test_archived_student_cannot_access_student_preferences(): void
    {
        $user = $this->createStudentInIntake(isActive: true, archivedAt: now()->toDateTimeString());
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/student/preferences');

        $response->assertStatus(403)
            ->assertJsonFragment(['message' => 'Your access has been suspended. Please contact your administrator if you believe this is an error.']);
    }

    public function test_archived_student_cannot_access_student_me(): void
    {
        $user = $this->createStudentInIntake(isActive: true, archivedAt: now()->toDateTimeString());
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/student/me');

        $response->assertStatus(403);
    }

    public function test_archived_student_cannot_access_enrollment_status(): void
    {
        $user = $this->createStudentInIntake(isActive: true, archivedAt: now()->toDateTimeString());
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/analytics/enrollment-status');

        $response->assertStatus(403);
    }

    public function test_admin_can_access_student_routes(): void
    {
        $response = $this->withToken($this->adminToken)->getJson('/api/student/preferences');

        $response->assertStatus(200);
    }

    public function test_admin_can_access_enrollment_status(): void
    {
        $response = $this->withToken($this->adminToken)->getJson('/api/analytics/enrollment-status');

        $response->assertStatus(200);
    }

    public function test_student_not_in_intake_cannot_access(): void
    {
        $userId = (string) Str::ulid();
        $user = User::factory()->create([
            'user_id' => $userId,
            'role' => 'STUDENT',
            'email' => 'no-intake.'.Str::random(6).'@example.com',
        ]);
        // No intake_students record
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/student/preferences');

        $response->assertStatus(403)
            ->assertJsonFragment(['message' => 'You are not in the current year intake. Please contact your administrator.']);
    }

    public function test_reactivated_student_can_access_again(): void
    {
        $user = $this->createStudentInIntake(isActive: false);
        $token = $user->createToken('test-token')->plainTextToken;

        $this->withToken($token)->getJson('/api/student/preferences')->assertStatus(403);

        DB::table('intake_students')
            ->where('user_id', $user->user_id)
            ->where('year_id', $this->currentYearId)
            ->update(['is_active' => true]);

        $response = $this->withToken($token)->getJson('/api/student/preferences');

        $response->assertStatus(200);
    }

    public function test_restored_archived_student_can_access_again(): void
    {
        $user = $this->createStudentInIntake(isActive: true, archivedAt: now()->toDateTimeString());
        $token = $user->createToken('test-token')->plainTextToken;

        $this->withToken($token)->getJson('/api/student/preferences')->assertStatus(403);

        DB::table('intake_students')
            ->where('user_id', $user->user_id)
            ->where('year_id', $this->currentYearId)
            ->update(['archived_at' => null]);

        $response = $this->withToken($token)->getJson('/api/student/preferences');

        $response->assertStatus(200);
    }

    public function test_inactive_student_cannot_access_student_tracks(): void
    {
        $user = $this->createStudentInIntake(isActive: false);
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/student/tracks');

        $response->assertStatus(403);
    }

    public function test_inactive_student_cannot_access_common_modules(): void
    {
        $user = $this->createStudentInIntake(isActive: false);
        $token = $user->createToken('test-token')->plainTextToken;

        $response = $this->withToken($token)->getJson('/api/student/common-modules');

        $response->assertStatus(403);
    }
}
