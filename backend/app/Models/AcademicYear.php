<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class AcademicYear extends Model
{
    /**
     * The primary key associated with the table.
     *
     * @var string
     */
    protected $primaryKey = 'year_id';

    /**
     * The attributes that are mass assignable.
     *
     * @var array
     */
    protected $fillable = [
        'year_label',
        'start_date',
        'end_date',
        'is_current',
        'selection_open',
        'allow_secondary_track',
        'max_modules_per_student',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array
     */
    protected $casts = [
        'start_date' => 'date',
        'end_date' => 'date',
        'is_current' => 'boolean',
        'selection_open' => 'boolean',
        'allow_secondary_track' => 'boolean',
        'max_modules_per_student' => 'integer',
    ];

    /**
     * Disable timestamps if not present in migration (I recall checking, default mig uses timestamps() usually, let me double check)
     * Actually standard make:migration has $table->timestamps().
     * The file `2025_10_24_113058_create_academic_years_table.php` did NOT show timestamps in the snippet I saw earlier (lines 1-46).
     * It ended at line 36 for `up`, line 46 for file.
     * Wait, looking at Step 811... line 36 was end of `up`. There was NO `$table->timestamps()`.
     * So I must disable timestamps.
     */
    public $timestamps = false; // Verified: no timestamps in migration

    /**
     * Scope a query to only include the current academic year.
     */
    public function scopeCurrent(Builder $query): void
    {
        $query->where('is_current', true);
    }

    /**
     * Get the Intake Students for this academic year.
     */
    public function intakeStudents()
    {
        return $this->hasMany(IntakeStudent::class, 'year_id');
    }

    /**
     * Get the Track Preferences for this academic year.
     */
    public function trackPreferences()
    {
        return $this->hasMany(StudentTrackPreference::class, 'year_id');
    }

    /**
     * Get the Module Preferences for this academic year.
     */
    public function modulePreferences()
    {
        return $this->hasMany(StudentModulePreference::class, 'year_id');
    }
}
