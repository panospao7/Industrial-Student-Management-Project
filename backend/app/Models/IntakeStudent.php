<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class IntakeStudent extends Model
{
    use HasFactory;

    protected $primaryKey = 'intake_id';

    protected $fillable = [
        'year_id',
        'email',
        'email_canonical',
        'user_id',
        'invited_at',
        'first_login_at',
        'enrollment_completed_at',
        'is_active',
        'inactive_reason',
        'inactive_at',
        'archived_at',
        'is_partial_enrollment',
        'admin_notes',
        'form_open_until',
        'form_closed_until',
    ];

    /**
     * The attributes that should be cast.
     */
    protected $casts = [
        'is_active' => 'boolean',
        'is_partial_enrollment' => 'boolean',
        'invited_at' => 'datetime',
        'first_login_at' => 'datetime',
        'enrollment_completed_at' => 'datetime',
        'inactive_at' => 'datetime',
        'archived_at' => 'datetime',
        'form_open_until' => 'datetime',
        'form_closed_until' => 'datetime',
    ];

    /**
     * Get the academic year.
     */
    public function academicYear()
    {
        return $this->belongsTo(AcademicYear::class, 'year_id');
    }

    /**
     * Get the user.
     */
    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
