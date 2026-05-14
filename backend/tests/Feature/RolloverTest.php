<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\IntakeStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RolloverTest extends TestCase
{
    use RefreshDatabase;

    protected $currentYear;

    protected $nextYear;

    protected $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->currentYear = AcademicYear::where('year_label', '2025/2026')->first();
        if (! $this->currentYear) {
            $this->currentYear = AcademicYear::create([
                'year_label' => '2025/2026',
                'start_date' => '2025-09-01',
                'end_date' => '2026-06-30',
                'is_current' => true,
                'selection_open' => true,
            ]);
        } else {
            $this->currentYear->update(['is_current' => true, 'selection_open' => true]);
        }

        $this->nextYear = AcademicYear::create([
            'year_label' => '2026/2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
            'is_current' => false,
            'selection_open' => false,
        ]);

        $this->admin = User::factory()->create(['role' => 'ADMIN']);

        \DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'open']
        );
    }

    private function createStudentInYear($yearId): array
    {
        $user = User::factory()->create(['role' => 'STUDENT']);
        $intake = IntakeStudent::create([
            'year_id' => $yearId,
            'user_id' => $user->user_id,
            'email' => $user->email,
            'email_canonical' => strtolower($user->email),
            'is_active' => true,
        ]);

        return [$user, $intake];
    }

    private function setEnrollmentConfig(array $config): void
    {
        foreach ($config as $key => $value) {
            \DB::table('system_configuration')->updateOrInsert(
                ['config_key' => $key],
                ['config_value' => $value]
            );
        }
    }

    private function getConfigValue(string $key): ?string
    {
        return \DB::table('system_configuration')
            ->where('config_key', $key)
            ->value('config_value');
    }

    // ── Core rollover: archiving ─────────────────────────────────────

    /** @test */
    public function rollover_archives_old_year_students()
    {
        [$student1] = $this->createStudentInYear($this->currentYear->year_id);
        [$student2] = $this->createStudentInYear($this->currentYear->year_id);

        $this->actingAs($this->admin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current", [
            'archive_students' => true,
            'reset_form_config' => true,
        ]);

        $response->assertStatus(200);
        $response->assertJson(['archived_students' => 2]);

        $archived = \DB::table('intake_students')
            ->where('user_id', $student1->user_id)
            ->where('year_id', $this->currentYear->year_id)
            ->first();

        $this->assertNotNull($archived->archived_at);
    }

    /** @test */
    public function rollover_without_archiving_preserves_students()
    {
        [$student] = $this->createStudentInYear($this->currentYear->year_id);

        $this->actingAs($this->admin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current", [
            'archive_students' => false,
            'reset_form_config' => true,
        ]);

        $response->assertStatus(200);
        $response->assertJson(['archived_students' => 0]);

        $intake = \DB::table('intake_students')
            ->where('user_id', $student->user_id)
            ->where('year_id', $this->currentYear->year_id)
            ->first();

        $this->assertNull($intake->archived_at);
    }

    /** @test */
    public function rollover_only_archives_current_year_students()
    {
        $olderYear = AcademicYear::create([
            'year_label' => '2024/2025',
            'start_date' => '2024-09-01',
            'end_date' => '2025-06-30',
            'is_current' => false,
        ]);

        [$currentStudent] = $this->createStudentInYear($this->currentYear->year_id);
        [$olderStudent] = $this->createStudentInYear($olderYear->year_id);

        $this->actingAs($this->admin);

        $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current", [
            'archive_students' => true,
        ]);

        $currentIntake = \DB::table('intake_students')
            ->where('user_id', $currentStudent->user_id)
            ->where('year_id', $this->currentYear->year_id)
            ->first();
        $this->assertNotNull($currentIntake->archived_at);

        $olderIntake = \DB::table('intake_students')
            ->where('user_id', $olderStudent->user_id)
            ->where('year_id', $olderYear->year_id)
            ->first();
        $this->assertNull($olderIntake->archived_at);
    }

    /** @test */
    public function rollover_skips_already_archived_students()
    {
        [$student] = $this->createStudentInYear($this->currentYear->year_id);

        $frozenTime = now()->subDays(5);
        \DB::table('intake_students')
            ->where('user_id', $student->user_id)
            ->update(['archived_at' => $frozenTime]);

        $this->actingAs($this->admin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current", [
            'archive_students' => true,
        ]);

        $response->assertJson(['archived_students' => 0]);

        $intake = \DB::table('intake_students')
            ->where('user_id', $student->user_id)
            ->first();
        $this->assertEquals($frozenTime->toDateTimeString(), $intake->archived_at);
    }

    // ── Core rollover: year switching ────────────────────────────────

    /** @test */
    public function rollover_switches_current_year_flag()
    {
        $this->actingAs($this->admin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        $response->assertStatus(200);

        $this->currentYear->refresh();
        $this->nextYear->refresh();

        $this->assertFalse($this->currentYear->is_current);
        $this->assertTrue($this->nextYear->is_current);
    }

    /** @test */
    public function rollover_rejects_already_current_year()
    {
        $this->actingAs($this->admin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->currentYear->year_id}/make-current");

        $response->assertStatus(200);
        $response->assertJson(['message' => 'Year is already current.']);

        $this->currentYear->refresh();
        $this->assertTrue($this->currentYear->is_current);
    }

    /** @test */
    public function rollover_returns_404_for_invalid_year()
    {
        $this->actingAs($this->admin);

        $response = $this->patchJson('/api/admin/academic-years/999999/make-current');
        $response->assertStatus(404);
    }

    // ── Form configuration reset ─────────────────────────────────────

    /** @test */
    public function rollover_closes_enrollment_form()
    {
        $this->actingAs($this->admin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current", [
            'archive_students' => false,
            'reset_form_config' => true,
        ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('system_configuration', [
            'config_key' => 'enrollment_status',
            'config_value' => 'closed',
        ]);

        $this->currentYear->refresh();
        $this->assertFalse($this->currentYear->selection_open);
    }

    /** @test */
    public function rollover_without_reset_preserves_enrollment_status()
    {
        $this->actingAs($this->admin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current", [
            'archive_students' => false,
            'reset_form_config' => false,
        ]);

        $response->assertStatus(200);

        $this->assertDatabaseHas('system_configuration', [
            'config_key' => 'enrollment_status',
            'config_value' => 'open',
        ]);
    }

    // ── Enrollment dates and auto-transition flags ───────────────────

    /** @test */
    public function rollover_resets_enrollment_dates()
    {
        $this->setEnrollmentConfig([
            'enrollment_start_date' => '2025-10-01 00:00:00',
            'enrollment_deadline' => '2026-03-15 23:59:00',
            'enrollment_closed_at' => '2026-03-15 23:59:00',
            'enrollment_status_updated_at' => '2025-10-01 00:00:00',
        ]);

        $this->actingAs($this->admin);
        $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        $this->assertNull($this->getConfigValue('enrollment_start_date'));
        $this->assertNull($this->getConfigValue('enrollment_deadline'));
        $this->assertNull($this->getConfigValue('enrollment_closed_at'));
        $this->assertNull($this->getConfigValue('enrollment_status_updated_at'));
    }

    /** @test */
    public function rollover_resets_auto_transition_flags()
    {
        $this->setEnrollmentConfig([
            'enrollment_auto_open_fired' => '2025-10-01 08:00:00',
            'enrollment_auto_close_fired' => '2026-03-15 23:59:00',
        ]);

        $this->actingAs($this->admin);
        $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        $this->assertNull($this->getConfigValue('enrollment_auto_open_fired'));
        $this->assertNull($this->getConfigValue('enrollment_auto_close_fired'));
    }

    /** @test */
    public function auto_transition_does_not_fire_after_rollover_with_stale_dates()
    {
        $this->setEnrollmentConfig([
            'enrollment_start_date' => now()->subDays(30)->toDateTimeString(),
            'enrollment_deadline' => now()->addDays(30)->toDateTimeString(),
            'enrollment_auto_open_fired' => now()->subDays(29)->toDateTimeString(),
        ]);

        $this->actingAs($this->admin);
        $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        // Status should be closed, dates should be null
        $this->assertEquals('closed', $this->getConfigValue('enrollment_status'));
        $this->assertNull($this->getConfigValue('enrollment_start_date'));
        $this->assertNull($this->getConfigValue('enrollment_auto_open_fired'));

        // Run auto-transitions -- should NOT open form (no dates configured)
        \App\Services\EnrollmentAutoTransitionService::performAutoTransitions();

        $this->assertEquals('closed', $this->getConfigValue('enrollment_status'));
    }

    // ── Draft configuration cleanup ──────────────────────────────────

    /** @test */
    public function rollover_clears_draft_configuration_on_all_tracks()
    {
        $track1 = \DB::table('tracks')->insertGetId([
            'track_name' => 'Track A',
            'track_code' => 'TRA',
            'is_active' => true,
            'draft_configuration' => json_encode(['modules' => [1, 2, 3]]),
        ], 'track_id');

        $track2 = \DB::table('tracks')->insertGetId([
            'track_name' => 'Track B',
            'track_code' => 'TRB',
            'is_active' => true,
            'draft_configuration' => json_encode(['modules' => [4, 5]]),
        ], 'track_id');

        $this->actingAs($this->admin);
        $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        $this->assertNull(\DB::table('tracks')->where('track_id', $track1)->value('draft_configuration'));
        $this->assertNull(\DB::table('tracks')->where('track_id', $track2)->value('draft_configuration'));
    }

    /** @test */
    public function rollover_does_not_affect_tracks_without_drafts()
    {
        $trackId = \DB::table('tracks')->insertGetId([
            'track_name' => 'Clean Track',
            'track_code' => 'CLN',
            'is_active' => true,
            'draft_configuration' => null,
        ], 'track_id');

        $this->actingAs($this->admin);

        // Should not throw or error
        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");
        $response->assertStatus(200);

        $this->assertNull(\DB::table('tracks')->where('track_id', $trackId)->value('draft_configuration'));
    }

    // ── Activity log ─────────────────────────────────────────────────

    /** @test */
    public function rollover_creates_activity_log_entry()
    {
        [$student] = $this->createStudentInYear($this->currentYear->year_id);

        $this->actingAs($this->admin);
        $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        $this->assertDatabaseHas('activity_logs', [
            'action' => 'academic_year_rollover',
            'loggable_type' => 'academic_year',
            'loggable_id' => $this->nextYear->year_id,
            'performed_by' => $this->admin->user_id,
        ]);

        $log = \DB::table('activity_logs')
            ->where('action', 'academic_year_rollover')
            ->first();

        $metadata = json_decode($log->metadata, true);
        $this->assertEquals($this->currentYear->year_id, $metadata['old_year_id']);
        $this->assertEquals($this->nextYear->year_id, $metadata['new_year_id']);
        $this->assertEquals(1, $metadata['archived_students']);
    }

    /** @test */
    public function rollover_log_records_zero_archived_when_skipped()
    {
        $this->actingAs($this->admin);
        $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current", [
            'archive_students' => false,
        ]);

        $log = \DB::table('activity_logs')
            ->where('action', 'academic_year_rollover')
            ->first();

        $this->assertNotNull($log);
        $metadata = json_decode($log->metadata, true);
        $this->assertEquals(0, $metadata['archived_students']);
        $this->assertFalse($metadata['archive_students']);
    }

    // ── Curriculum warning ───────────────────────────────────────────

    /** @test */
    public function rollover_warns_when_target_year_has_no_curriculum()
    {
        $this->actingAs($this->admin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        $response->assertStatus(200);
        $response->assertJsonStructure(['warnings']);

        $warnings = $response->json('warnings');
        $this->assertNotEmpty($warnings);
        $this->assertStringContainsString('no curriculum', $warnings[0]);
    }

    /** @test */
    public function rollover_no_warning_when_target_year_has_curriculum()
    {
        $trackId = \DB::table('tracks')->insertGetId([
            'track_name' => 'Test Track',
            'track_code' => 'TST',
            'is_active' => true,
        ], 'track_id');

        $moduleId = \DB::table('modules')->insertGetId([
            'module_name' => 'Test Module',
            'module_code' => 'TST101',
            'credits' => 10,
            'is_active' => true,
        ], 'module_id');

        $typeId = \DB::table('module_types')->where('type_name', 'CORE')->value('type_id');
        if (! $typeId) {
            $typeId = \DB::table('module_types')->insertGetId(['type_name' => 'CORE'], 'type_id');
        }

        \DB::table('track_modules')->insert([
            'track_id' => $trackId,
            'module_id' => $moduleId,
            'module_type_id' => $typeId,
            'year_id' => $this->nextYear->year_id,
        ]);

        $this->actingAs($this->admin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        $response->assertStatus(200);
        $this->assertEmpty($response->json('warnings'));
    }

    // ── Student preferences preservation ─────────────────────────────

    /** @test */
    public function rollover_preserves_student_preferences()
    {
        [$student] = $this->createStudentInYear($this->currentYear->year_id);

        $trackId = \DB::table('tracks')->insertGetId([
            'track_name' => 'Pref Track',
            'track_code' => 'PRT',
            'is_active' => true,
        ], 'track_id');

        \DB::table('student_track_preferences')->insert([
            'user_id' => $student->user_id,
            'track_id' => $trackId,
            'preference_rank' => 1,
            'status' => 'submitted',
            'year_id' => $this->currentYear->year_id,
        ]);

        $this->actingAs($this->admin);
        $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        $this->assertDatabaseHas('student_track_preferences', [
            'user_id' => $student->user_id,
            'track_id' => $trackId,
            'year_id' => $this->currentYear->year_id,
            'status' => 'submitted',
        ]);
    }

    // ── Authorization ────────────────────────────────────────────────

    /** @test */
    public function rollover_requires_admin_role()
    {
        $student = User::factory()->create(['role' => 'STUDENT']);
        $this->actingAs($student);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");
        $this->assertContains($response->status(), [401, 403]);
    }

    /** @test */
    public function rollover_allowed_for_super_admin()
    {
        $superAdmin = User::factory()->create(['role' => 'SUPER_ADMIN']);
        $this->actingAs($superAdmin);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");
        $response->assertStatus(200);
    }

    /** @test */
    public function rollover_blocked_for_staff()
    {
        $staff = User::factory()->create(['role' => 'STAFF']);
        $this->actingAs($staff);

        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");
        $this->assertContains($response->status(), [401, 403]);
    }

    /** @test */
    public function rollover_blocked_for_unauthenticated_user()
    {
        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");
        $response->assertStatus(401);
    }

    // ── Transactional integrity ──────────────────────────────────────

    /** @test */
    public function rollover_is_atomic_all_changes_applied_together()
    {
        [$student] = $this->createStudentInYear($this->currentYear->year_id);

        $this->setEnrollmentConfig([
            'enrollment_start_date' => '2025-10-01',
            'enrollment_deadline' => '2026-03-15',
            'enrollment_auto_open_fired' => '2025-10-01 08:00:00',
        ]);

        \DB::table('tracks')->insert([
            'track_name' => 'Draft Track',
            'track_code' => 'DRF',
            'is_active' => true,
            'draft_configuration' => json_encode(['test' => true]),
        ]);

        $this->actingAs($this->admin);
        $response = $this->patchJson("/api/admin/academic-years/{$this->nextYear->year_id}/make-current");

        $response->assertStatus(200);

        // All changes applied in one transaction
        $this->nextYear->refresh();
        $this->currentYear->refresh();

        $this->assertTrue($this->nextYear->is_current);
        $this->assertFalse($this->currentYear->is_current);
        $this->assertEquals('closed', $this->getConfigValue('enrollment_status'));
        $this->assertNull($this->getConfigValue('enrollment_start_date'));
        $this->assertNull($this->getConfigValue('enrollment_deadline'));
        $this->assertNull($this->getConfigValue('enrollment_auto_open_fired'));

        $archived = \DB::table('intake_students')
            ->where('user_id', $student->user_id)
            ->first();
        $this->assertNotNull($archived->archived_at);

        $draft = \DB::table('tracks')
            ->where('track_code', 'DRF')
            ->value('draft_configuration');
        $this->assertNull($draft);

        $this->assertDatabaseHas('activity_logs', [
            'action' => 'academic_year_rollover',
        ]);
    }
}
