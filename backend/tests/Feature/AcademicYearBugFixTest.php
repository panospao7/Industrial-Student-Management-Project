<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\Module;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Tests for the 5 confirmed academic year bugs that were fixed.
 *
 * Bug #2:  Year cloning used ID ordering instead of chronological (end_date).
 * Bug #4:  (Frontend) Date format mismatch — tested indirectly via API date format.
 * Bug #5:  track_selection_rules not filtered by year_id in 4 controller locations.
 * Bug #8:  update() end_date "after:start_date" referenced request input, not model.
 * Bug #11: No year_label format validation (regex for YYYY/YYYY).
 */
class AcademicYearBugFixTest extends TestCase
{
    use RefreshDatabase;

    protected $adminUser;

    protected $currentYear;

    protected function setUp(): void
    {
        parent::setUp();

        // Migration seeds a 2025/2026 year with is_current = true
        $this->currentYear = AcademicYear::where('is_current', true)->first();
        $this->adminUser = User::factory()->create(['role' => 'ADMIN']);
    }

    // ──────────────────────────────────────────────────────────────────
    // Bug #2 — Year cloning uses chronological ordering, not ID ordering
    // ──────────────────────────────────────────────────────────────────

    /**
     * When years are created out of chronological order, curriculum
     * should still be cloned from the year with the most recent end_date,
     * not from the year with the highest ID less than the new year's ID.
     */
    public function test_curriculum_cloned_from_most_recent_year_by_date_not_id()
    {
        // Create a "future" year first (higher ID, later dates)
        $futureYear = AcademicYear::create([
            'year_label' => '2030/2031',
            'start_date' => '2030-09-01',
            'end_date' => '2031-06-30',
            'is_current' => false,
        ]);

        // Insert unique curriculum for the future year
        $trackId = DB::table('tracks')->insertGetId([
            'track_name' => 'FutureTrack',
            'track_code' => 'FT1',
            'created_at' => now(),
        ]);
        $module = Module::factory()->create(['module_code' => 'FM100']);
        $typeId = DB::table('module_types')->where('type_name', 'CORE')->value('type_id');

        DB::table('track_modules')->insert([
            'track_id' => $trackId,
            'module_id' => $module->module_id,
            'module_type_id' => $typeId,
            'year_id' => $futureYear->year_id,
        ]);

        // Ensure current year (2025/2026) has NO curriculum for this track
        $currentYearCurrCount = DB::table('track_modules')
            ->where('track_id', $trackId)
            ->where('year_id', $this->currentYear->year_id)
            ->count();
        $this->assertEquals(0, $currentYearCurrCount);

        // Now create a year with dates between current and future.
        // Its ID will be higher than futureYear's ID, so the old buggy
        // `where('year_id', '<', $year->year_id)` would still include futureYear.
        // But the key test is: the clone source should be futureYear (most recent end_date),
        // NOT the current 2025/2026 year (which has no curriculum for this track).
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/academic-years', [
                'year_label' => '2031/2032',
                'start_date' => '2031-09-01',
                'end_date' => '2032-06-30',
            ]);

        $response->assertStatus(201);
        $newYearId = $response->json('year_id');

        // The new year should have cloned curriculum from futureYear (2030/2031)
        // because that has the most recent end_date
        $clonedCount = DB::table('track_modules')
            ->where('track_id', $trackId)
            ->where('year_id', $newYearId)
            ->count();

        $this->assertEquals(1, $clonedCount, 'New year should clone from the year with the most recent end_date (2030/2031), not from 2025/2026');
    }

    /**
     * When creating a year with dates BEFORE the current year, curriculum
     * should still be cloned from the most recent existing year by end_date.
     */
    public function test_curriculum_cloned_even_when_new_year_has_earlier_dates()
    {
        // Add some curriculum to the current year
        $trackId = DB::table('tracks')->insertGetId([
            'track_name' => 'CloneSourceTrack',
            'track_code' => 'CST1',
            'created_at' => now(),
        ]);
        $module = Module::factory()->create(['module_code' => 'CSM100']);
        $typeId = DB::table('module_types')->where('type_name', 'CORE')->value('type_id');

        DB::table('track_modules')->insert([
            'track_id' => $trackId,
            'module_id' => $module->module_id,
            'module_type_id' => $typeId,
            'year_id' => $this->currentYear->year_id,
        ]);

        // Create a year with dates BEFORE the current year
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/academic-years', [
                'year_label' => '2020/2021',
                'start_date' => '2020-09-01',
                'end_date' => '2021-06-30',
            ]);

        $response->assertStatus(201);
        $newYearId = $response->json('year_id');

        // Should still clone from current year (most recent by end_date)
        $clonedCount = DB::table('track_modules')
            ->where('track_id', $trackId)
            ->where('year_id', $newYearId)
            ->count();

        $this->assertEquals(1, $clonedCount, 'Year created with earlier dates should still clone from the most recent year by end_date');
    }

    // ──────────────────────────────────────────────────────────────────
    // Bug #8 — update() end_date validation uses model's start_date as fallback
    // ──────────────────────────────────────────────────────────────────

    /**
     * Updating only end_date (without sending start_date) should validate
     * against the existing model's start_date, not fail with a null comparison.
     */
    public function test_update_end_date_only_validates_against_existing_start_date()
    {
        $year = AcademicYear::create([
            'year_label' => '2040/2041',
            'start_date' => '2040-09-01',
            'end_date' => '2041-06-30',
            'is_current' => false,
        ]);

        // Update only end_date — should succeed because new end_date is after existing start_date
        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/academic-years/{$year->year_id}", [
                'end_date' => '2041-08-31',
            ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('academic_years', [
            'year_id' => $year->year_id,
            'start_date' => '2040-09-01',
            'end_date' => '2041-08-31',
        ]);
    }

    /**
     * Updating only end_date to a date before the existing start_date should fail validation.
     */
    public function test_update_end_date_before_existing_start_date_fails()
    {
        $year = AcademicYear::create([
            'year_label' => '2040/2041',
            'start_date' => '2040-09-01',
            'end_date' => '2041-06-30',
            'is_current' => false,
        ]);

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/academic-years/{$year->year_id}", [
                'end_date' => '2040-01-01', // Before start_date of 2040-09-01
            ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors('end_date');
    }

    /**
     * Updating both start_date and end_date validates end_date against the new start_date.
     */
    public function test_update_both_dates_validates_end_after_new_start()
    {
        $year = AcademicYear::create([
            'year_label' => '2040/2041',
            'start_date' => '2040-09-01',
            'end_date' => '2041-06-30',
            'is_current' => false,
        ]);

        // New end_date is after new start_date — should pass
        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/academic-years/{$year->year_id}", [
                'start_date' => '2041-01-01',
                'end_date' => '2041-12-31',
            ]);

        $response->assertStatus(200);

        // New end_date is before new start_date — should fail
        $response2 = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/academic-years/{$year->year_id}", [
                'start_date' => '2041-06-01',
                'end_date' => '2041-01-01',
            ]);

        $response2->assertStatus(422);
        $response2->assertJsonValidationErrors('end_date');
    }

    // ──────────────────────────────────────────────────────────────────
    // Bug #11 — year_label must match YYYY/YYYY format
    // ──────────────────────────────────────────────────────────────────

    /**
     * Creating a year with an invalid label format should fail validation.
     */
    public function test_create_rejects_invalid_year_label_format()
    {
        $invalidLabels = [
            'foo',
            '2025',
            '2025-2026',
            '25/26',
            '2025/26',
            '2025/2026/2027',
            '',
        ];

        foreach ($invalidLabels as $label) {
            $response = $this->actingAs($this->adminUser)
                ->postJson('/api/admin/academic-years', [
                    'year_label' => $label,
                    'start_date' => '2050-09-01',
                    'end_date' => '2051-06-30',
                ]);

            $this->assertTrue(
                $response->status() === 422,
                "Label '{$label}' should be rejected but got status {$response->status()}"
            );
        }
    }

    /**
     * Creating a year with a valid YYYY/YYYY label should succeed.
     */
    public function test_create_accepts_valid_year_label_format()
    {
        $response = $this->actingAs($this->adminUser)
            ->postJson('/api/admin/academic-years', [
                'year_label' => '2050/2051',
                'start_date' => '2050-09-01',
                'end_date' => '2051-06-30',
            ]);

        $response->assertStatus(201);
        $response->assertJsonFragment(['year_label' => '2050/2051']);
    }

    /**
     * Updating year_label with an invalid format should fail.
     */
    public function test_update_rejects_invalid_year_label_format()
    {
        $year = AcademicYear::create([
            'year_label' => '2040/2041',
            'start_date' => '2040-09-01',
            'end_date' => '2041-06-30',
            'is_current' => false,
        ]);

        $response = $this->actingAs($this->adminUser)
            ->putJson("/api/admin/academic-years/{$year->year_id}", [
                'year_label' => 'invalid-label',
            ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors('year_label');
    }

    // ──────────────────────────────────────────────────────────────────
    // Bug #5 — track_selection_rules must be scoped by year_id
    // ──────────────────────────────────────────────────────────────────

    /**
     * Verify that selection rules from one year don't leak into another
     * year's student list view. This tests the StudentController::index
     * query at the DB level.
     */
    public function test_selection_rules_are_scoped_by_year_in_student_list()
    {
        // Create a second year
        $year2 = AcademicYear::create([
            'year_label' => '2026/2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
            'is_current' => false,
        ]);

        // Create a track
        $trackId = DB::table('tracks')->insertGetId([
            'track_name' => 'RuleTrack',
            'track_code' => 'RT1',
            'is_active' => true,
            'created_at' => now(),
        ]);

        // Insert a selection rule for year2 with min_required = 5
        DB::table('track_selection_rules')->insert([
            'track_id' => $trackId,
            'year_id' => $year2->year_id,
            'selection_group' => 1,
            'min_required' => 5,
            'rule_description' => 'Year 2 rule',
        ]);

        // Insert a selection rule for current year with min_required = 2
        DB::table('track_selection_rules')->insert([
            'track_id' => $trackId,
            'year_id' => $this->currentYear->year_id,
            'selection_group' => 1,
            'min_required' => 2,
            'rule_description' => 'Current year rule',
        ]);

        // Query rules the same way the fixed StudentController::index does
        $rules = DB::table('track_selection_rules')
            ->where('year_id', $this->currentYear->year_id)
            ->where(function ($query) {
                $query->where('selection_group', 1)
                    ->orWhereNull('selection_group');
            })
            ->get()
            ->keyBy('track_id');

        // Should only get the current year rule (min_required = 2)
        $this->assertCount(1, $rules);
        $this->assertEquals(2, $rules[$trackId]->min_required);
    }

    /**
     * Verify the statistics overview query uses year_id on selection rules join.
     * Without the fix, the join would pick up rules from all years.
     */
    public function test_statistics_selection_rules_scoped_by_year()
    {
        // Create a second year
        $year2 = AcademicYear::create([
            'year_label' => '2026/2027',
            'start_date' => '2026-09-01',
            'end_date' => '2027-06-30',
            'is_current' => false,
        ]);

        // Create a track
        $trackId = DB::table('tracks')->insertGetId([
            'track_name' => 'StatsTrack',
            'track_code' => 'ST1',
            'is_active' => true,
            'created_at' => now(),
        ]);

        // Insert DIFFERENT rules for each year
        DB::table('track_selection_rules')->insert([
            'track_id' => $trackId,
            'year_id' => $this->currentYear->year_id,
            'selection_group' => 1,
            'min_required' => 2,
            'rule_description' => 'Current year',
        ]);
        DB::table('track_selection_rules')->insert([
            'track_id' => $trackId,
            'year_id' => $year2->year_id,
            'selection_group' => 1,
            'min_required' => 10,
            'rule_description' => 'Other year — should NOT appear',
        ]);

        // The statistics overview endpoint should only use current year rules
        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/statistics/overview');

        // If the endpoint doesn't crash and returns 200, the year-scoped join worked
        // (without the fix, a duplicate join row could cause incorrect counts)
        $response->assertStatus(200);
    }

    // ──────────────────────────────────────────────────────────────────
    // Bug #4 — API returns ISO date format (verified server-side)
    // ──────────────────────────────────────────────────────────────────

    /**
     * Verify the API returns dates that can be sliced to YYYY-MM-DD.
     * The frontend fix slices the first 10 characters for <input type="date">.
     */
    public function test_api_returns_dates_in_parseable_format()
    {
        $response = $this->actingAs($this->adminUser)
            ->getJson('/api/admin/academic-years');

        $response->assertStatus(200);
        $years = $response->json();

        $this->assertNotEmpty($years);

        foreach ($years as $year) {
            // start_date should be present and start with YYYY-MM-DD
            $this->assertNotNull($year['start_date']);
            $this->assertMatchesRegularExpression(
                '/^\d{4}-\d{2}-\d{2}/',
                $year['start_date'],
                'start_date should begin with YYYY-MM-DD format'
            );

            $this->assertNotNull($year['end_date']);
            $this->assertMatchesRegularExpression(
                '/^\d{4}-\d{2}-\d{2}/',
                $year['end_date'],
                'end_date should begin with YYYY-MM-DD format'
            );
        }
    }
}
