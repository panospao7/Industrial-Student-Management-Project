<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\IntakeStudent;
use App\Models\Module;
use App\Models\ModuleType;
use App\Models\StudentTrackPreference;
use App\Models\Track;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AcademicYearDataIntegrityTest extends TestCase
{
    use RefreshDatabase;

    protected $yearA;

    protected $yearB;

    protected $student;

    protected $track;

    protected $track2;

    protected $module;

    protected $optionalTypeId;

    protected function setUp(): void
    {
        parent::setUp();

        // Use the seeded academic year from migration as Year A
        $this->yearA = AcademicYear::where('year_label', '2025/2026')->first();

        // If not found (shouldn't happen with RefreshDatabase), create it
        if (! $this->yearA) {
            $this->yearA = AcademicYear::create([
                'year_label' => '2025/2026',
                'start_date' => '2025-09-01',
                'end_date' => '2026-06-30',
                'is_current' => true,
                'selection_open' => true,
            ]);
        } else {
            // Ensure it's current and open for testing
            $this->yearA->update(['is_current' => true, 'selection_open' => true]);
        }

        // Create Year B (non-current) for multi-year testing
        $this->yearB = AcademicYear::create([
            'year_label' => '2026/2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
            'is_current' => false,
            'selection_open' => true,
        ]);

        // Get or create OPTIONAL module type
        $this->optionalTypeId = ModuleType::where('type_name', 'OPTIONAL')->value('type_id');
        if (! $this->optionalTypeId) {
            $this->optionalTypeId = ModuleType::create(['type_name' => 'OPTIONAL'])->type_id;
        }

        // Create a student
        $this->student = User::factory()->create(['role' => 'STUDENT']);

        // Create Track 1
        $this->track = Track::create([
            'track_name' => 'Test Track Alpha',
            'track_code' => 'TTA-01',
            'description' => 'A test track',
            'color_hex' => '#000000',
            'is_active' => true,
        ]);

        // Create Track 2 (needed for 2-track validation)
        $this->track2 = Track::create([
            'track_name' => 'Test Track Beta',
            'track_code' => 'TTB-02',
            'description' => 'Secondary track',
            'color_hex' => '#ffffff',
            'is_active' => true,
        ]);

        // Create Module
        $this->module = Module::create([
            'module_name' => 'Test Module Alpha',
            'module_code' => 'TMA-01',
            'description' => 'Test module description',
            'credits' => 20,
            'semester' => 'SEMESTER_1',
            'is_active' => true,
        ]);

        // Attach module to track 1 as optional (for Year A)
        $this->track->optionalModules()->attach($this->module->module_id, [
            'display_order' => 1,
            'module_type_id' => $this->optionalTypeId,
            'year_id' => $this->yearA->year_id,
        ]);

        // Add selection rule for track 1 (for Year A)
        \App\Models\TrackSelectionRule::create([
            'track_id' => $this->track->track_id,
            'selection_group' => 1,
            'min_required' => 1,
            'year_id' => $this->yearA->year_id,
        ]);

        // Enroll student in Year A
        IntakeStudent::create([
            'year_id' => $this->yearA->year_id,
            'user_id' => $this->student->user_id,
            'email' => $this->student->email,
            'email_canonical' => strtolower($this->student->email),
        ]);

        // Ensure enrollment is open for testing
        \DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'open']
        );
    }

    /** @test */
    public function preferences_are_scoped_to_correct_year_when_storing()
    {
        $this->actingAs($this->student);

        // Payload with 2 tracks (required for submission)
        $payload = [
            'status' => 'submitted',
            'track_preferences' => [
                ['track_id' => $this->track->track_id, 'preference_rank' => 1],
                ['track_id' => $this->track2->track_id, 'preference_rank' => 2],
            ],
            'module_preferences' => [
                [
                    'track_id' => $this->track->track_id,
                    'modules' => [
                        ['module_id' => $this->module->module_id, 'category' => 'mandatory', 'preference_rank' => 1],
                    ],
                ],
                [
                    'track_id' => $this->track2->track_id,
                    'modules' => [],
                ],
            ],
        ];

        // Store in Year A (current)
        $response = $this->postJson('/api/student/preferences', $payload);

        // Debug: Dump response if not 201
        if ($response->status() !== 201) {
            dump($response->json());
        }
        $response->assertStatus(201);

        // Verify saved with Year A
        $savedPrefs = StudentTrackPreference::where('user_id', $this->student->user_id)->get();

        $this->assertGreaterThan(0, $savedPrefs->count(), 'No preferences were saved');
        $this->assertTrue(
            $savedPrefs->every(fn ($p) => $p->year_id === $this->yearA->year_id),
            'All preferences should have yearA id. Found: '.$savedPrefs->pluck('year_id')->unique()->join(',')
        );
    }

    /** @test */
    public function admin_destroy_only_deletes_current_year_preferences()
    {
        // Ensure Year A is current for setup
        $this->yearA->update(['is_current' => true]);
        $this->yearB->update(['is_current' => false]);

        // Setup: Create preferences for Year A (will be preserved)
        $prefA = StudentTrackPreference::create([
            'user_id' => $this->student->user_id,
            'track_id' => $this->track->track_id,
            'year_id' => $this->yearA->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
        ]);

        // Setup: Create preferences for Year B (will be deleted)
        $prefB = StudentTrackPreference::create([
            'user_id' => $this->student->user_id,
            'track_id' => $this->track->track_id,
            'year_id' => $this->yearB->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
        ]);

        // Verify both records exist before deletion
        $this->assertDatabaseHas('student_track_preferences', ['preference_id' => $prefA->preference_id]);
        $this->assertDatabaseHas('student_track_preferences', ['preference_id' => $prefB->preference_id]);

        // NOW switch Year B to current (so destroy will target Year B)
        $this->yearA->update(['is_current' => false]);
        $this->yearB->update(['is_current' => true]);

        // Refresh models to ensure we have the latest state
        $this->yearA->refresh();
        $this->yearB->refresh();

        // Verify the switch worked
        $this->assertFalse($this->yearA->is_current, 'Year A should NOT be current');
        $this->assertTrue($this->yearB->is_current, 'Year B should be current');

        // Act as Admin
        $admin = User::factory()->create(['role' => 'ADMIN']);
        $this->actingAs($admin);

        // Destroy student preferences (should only affect current year = Year B)
        $response = $this->deleteJson("/api/students/{$this->student->user_id}");
        $response->assertStatus(200);

        // Verify Year B deleted
        $this->assertDatabaseMissing('student_track_preferences', [
            'preference_id' => $prefB->preference_id,
        ]);

        // Verify Year A preserved
        $this->assertDatabaseHas('student_track_preferences', [
            'preference_id' => $prefA->preference_id,
        ]);
    }
}
