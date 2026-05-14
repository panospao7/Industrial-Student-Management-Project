<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class ActivityLog extends Model
{
    use HasFactory;

    protected $primaryKey = 'log_id';

    public $incrementing = true;

    protected $fillable = [
        'loggable_type',
        'loggable_id',
        'year_id',
        'performed_by',
        'action',
        'description',
        'metadata',
    ];

    protected $casts = [
        'metadata' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    /**
     * Get the entity this log entry belongs to (polymorphic)
     */
    public function loggable(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * Get the admin who performed this action
     */
    public function performer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by', 'user_id');
    }

    /**
     * Get the academic year this log belongs to
     */
    public function academicYear(): BelongsTo
    {
        return $this->belongsTo(AcademicYear::class, 'year_id', 'year_id');
    }

    /**
     * Helper method to create activity log entry
     */
    public static function log(string $loggableType, string $loggableId, string $action, ?string $description = null, ?array $metadata = null, ?string $performedBy = null): self
    {
        // Auto-resolve year_id from the current academic year
        $yearId = \Illuminate\Support\Facades\DB::table('academic_years')
            ->where('is_current', true)
            ->value('year_id');

        return self::create([
            'loggable_type' => $loggableType,
            'loggable_id' => $loggableId,
            'year_id' => $yearId,
            'performed_by' => $performedBy,
            'action' => $action,
            'description' => $description,
            'metadata' => $metadata,
        ]);
    }
}
