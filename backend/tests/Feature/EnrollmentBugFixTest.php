<?php

namespace Tests\Feature;

use App\Models\AcademicYear;
use App\Models\IntakeStudent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Tests for Area 7 bug fixes: Edit Enrollment & Returning Students
 *
 * Bug E1: IntakeStudent model missing $fillable fields and $casts for
 * inactive_reason, inactive_at, is_partial_enrollment, admin_notes,
 * form_open_until, form_closed_until.
 */
class EnrollmentBugFixTest extends TestCase
{
    use RefreshDatabase;

    private AcademicYear $year;

    private User $student;

    protected function setUp(): void
    {
        parent::setUp();

        $this->year = AcademicYear::create([
            'year_label' => '2030/2031',
            'start_date' => '2030-09-01',
            'end_date' => '2031-08-31',
            'is_current' => true,
            'selection_open' => false,
        ]);

        $this->student = User::factory()->create(['role' => 'STUDENT']);
    }

    /** @test */
    public function intake_student_can_mass_assign_inactive_reason(): void
    {
        $intake = IntakeStudent::create([
            'year_id' => $this->year->year_id,
            'user_id' => $this->student->user_id,
            'email' => $this->student->email,
            'email_canonical' => strtolower($this->student->email),
            'is_active' => false,
            'inactive_reason' => 'Left the programme',
            'inactive_at' => now(),
        ]);

        $this->assertDatabaseHas('intake_students', [
            'intake_id' => $intake->intake_id,
            'inactive_reason' => 'Left the programme',
        ]);
        $this->assertInstanceOf(\Carbon\Carbon::class, $intake->fresh()->inactive_at);
    }

    /** @test */
    public function intake_student_casts_is_partial_enrollment_as_boolean(): void
    {
        $intake = IntakeStudent::create([
            'year_id' => $this->year->year_id,
            'user_id' => $this->student->user_id,
            'email' => $this->student->email,
            'email_canonical' => strtolower($this->student->email),
            'is_active' => true,
            'is_partial_enrollment' => true,
        ]);

        $fresh = $intake->fresh();
        $this->assertTrue($fresh->is_partial_enrollment);
        $this->assertIsBool($fresh->is_partial_enrollment);
    }

    /** @test */
    public function intake_student_can_mass_assign_admin_notes(): void
    {
        $intake = IntakeStudent::create([
            'year_id' => $this->year->year_id,
            'user_id' => $this->student->user_id,
            'email' => $this->student->email,
            'email_canonical' => strtolower($this->student->email),
            'is_active' => true,
            'admin_notes' => 'Returning student from 2024/2025',
        ]);

        $this->assertEquals('Returning student from 2024/2025', $intake->fresh()->admin_notes);
    }

    /** @test */
    public function intake_student_can_mass_assign_form_open_until(): void
    {
        $futureDate = now()->addDays(7);

        $intake = IntakeStudent::create([
            'year_id' => $this->year->year_id,
            'user_id' => $this->student->user_id,
            'email' => $this->student->email,
            'email_canonical' => strtolower($this->student->email),
            'is_active' => true,
            'form_open_until' => $futureDate,
        ]);

        $fresh = $intake->fresh();
        $this->assertInstanceOf(\Carbon\Carbon::class, $fresh->form_open_until);
        $this->assertTrue($fresh->form_open_until->isSameDay($futureDate));
    }

    /** @test */
    public function intake_student_can_mass_assign_form_closed_until(): void
    {
        $futureDate = now()->addDays(3);

        $intake = IntakeStudent::create([
            'year_id' => $this->year->year_id,
            'user_id' => $this->student->user_id,
            'email' => $this->student->email,
            'email_canonical' => strtolower($this->student->email),
            'is_active' => true,
            'form_closed_until' => $futureDate,
        ]);

        $fresh = $intake->fresh();
        $this->assertInstanceOf(\Carbon\Carbon::class, $fresh->form_closed_until);
        $this->assertTrue($fresh->form_closed_until->isSameDay($futureDate));
    }

    /** @test */
    public function intake_student_update_via_eloquent_works_for_new_fillable_fields(): void
    {
        $intake = IntakeStudent::create([
            'year_id' => $this->year->year_id,
            'user_id' => $this->student->user_id,
            'email' => $this->student->email,
            'email_canonical' => strtolower($this->student->email),
            'is_active' => true,
        ]);

        // Update all new fillable fields via Eloquent
        $intake->update([
            'is_active' => false,
            'inactive_reason' => 'Deferred studies',
            'inactive_at' => now(),
            'is_partial_enrollment' => true,
            'admin_notes' => 'Partial enrollment for returning student',
            'form_open_until' => now()->addDays(14),
            'form_closed_until' => now()->addDays(1),
        ]);

        $fresh = $intake->fresh();
        $this->assertFalse($fresh->is_active);
        $this->assertEquals('Deferred studies', $fresh->inactive_reason);
        $this->assertInstanceOf(\Carbon\Carbon::class, $fresh->inactive_at);
        $this->assertTrue($fresh->is_partial_enrollment);
        $this->assertEquals('Partial enrollment for returning student', $fresh->admin_notes);
        $this->assertInstanceOf(\Carbon\Carbon::class, $fresh->form_open_until);
        $this->assertInstanceOf(\Carbon\Carbon::class, $fresh->form_closed_until);
    }
}
