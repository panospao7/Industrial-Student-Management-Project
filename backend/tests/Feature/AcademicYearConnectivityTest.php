<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\IntakeStudent;
use App\Models\Module;
use App\Models\StudentModulePreference;
use App\Models\StudentTrackPreference;
use App\Models\Track;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AcademicYearConnectivityTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Test that a User can retrieve their associated records through the new models.
     */
    public function test_user_relationships_are_connected()
    {
        // 1. Setup Data
        // Use a year far in the future to avoid collision with migration-seeded '2025/2026'
        $year = AcademicYear::create([
            'year_label' => '2090/2091',
            'start_date' => '2090-09-01',
            'end_date' => '2091-06-30',
            'is_current' => true,
        ]);

        $user = User::factory()->create();

        $track = Track::create([
            'track_name' => 'Software Engineering',
            'track_code' => 'SE',
            'is_active' => true,
        ]);

        $module = Module::create([
            // Assuming Module factory or create logic
            'module_name' => 'Advanced Java',
            'module_code' => 'CS101',
            'description' => 'Test',
            'credits' => 20,
            'is_active' => true,
            'is_common' => false,
        ]);

        // 2. Create Records using the Models (proving models work)

        // Intake
        $intake = IntakeStudent::create([
            'year_id' => $year->year_id,
            'user_id' => $user->user_id,
            'email' => $user->email,
            'email_canonical' => strtolower($user->email),
        ]);

        // Track Preference
        $trackPref = StudentTrackPreference::create([
            'user_id' => $user->user_id,
            'track_id' => $track->track_id,
            'year_id' => $year->year_id,
            'preference_rank' => 1,
            'status' => 'submitted',
            'submitted_at' => now(),
        ]);

        // Module Preference
        $modPref = StudentModulePreference::create([
            'user_id' => $user->user_id,
            'track_id' => $track->track_id,
            'module_id' => $module->module_id,
            'year_id' => $year->year_id,
            'preference_rank' => 1,
            'category' => 'mandatory',
            'status' => 'submitted',
        ]);

        // 3. Verify Relationships via User model

        // Refresh user to load relations
        $user->refresh();

        // Check Intake
        $this->assertTrue($user->intakeRecords()->exists());
        $this->assertEquals($year->year_id, $user->intakeRecords->first()->year_id);

        // Check Track Preferences
        $this->assertTrue($user->trackPreferences()->exists());
        $this->assertEquals($track->track_id, $user->trackPreferences->first()->track_id);
        $this->assertEquals($year->year_id, $user->trackPreferences->first()->year_id);

        // Check Module Preferences
        $this->assertTrue($user->modulePreferences()->exists());
        $this->assertEquals($module->module_id, $user->modulePreferences->first()->module_id);

    }

    /**
     * Verify that AcademicYear can retrieve its related data (reverse relationship).
     */
    public function test_academic_year_relationships()
    {
        $year = AcademicYear::create([
            'year_label' => '2026/2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
        ]);

        $user = User::factory()->create();
        $track = Track::create(['track_name' => 'Data Science', 'track_code' => 'DS']);

        // Create a selection for this year

        // Create an intake for this year
        IntakeStudent::create([
            'year_id' => $year->year_id,
            'user_id' => $user->user_id,
            'email' => 'test@test.com',
            'email_canonical' => 'test@test.com',
        ]);

        // Verify

        $this->assertTrue($year->intakeStudents()->exists());
    }
}
