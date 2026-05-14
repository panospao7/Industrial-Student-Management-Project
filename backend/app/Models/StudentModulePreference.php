<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StudentModulePreference extends Model
{
    use HasFactory;

    protected $primaryKey = 'preference_id';

    public $incrementing = true;

    protected $fillable = [
        'user_id',
        'track_id',
        'module_id',
        'preference_rank',
        'category',
        'status',
        'submitted_at',
        'year_id',
    ];

    protected $casts = [
        'preference_rank' => 'integer',
        'submitted_at' => 'datetime',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    /**
     * Get the academic year.
     */
    public function academicYear(): BelongsTo
    {
        return $this->belongsTo(AcademicYear::class, 'year_id');
    }

    /**
     * Get the user (student) that owns this preference
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id', 'user_id');
    }

    /**
     * Get the track for this preference
     */
    public function track(): BelongsTo
    {
        return $this->belongsTo(Track::class, 'track_id', 'track_id');
    }

    /**
     * Get the module for this preference
     */
    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class, 'module_id', 'module_id');
    }
}
