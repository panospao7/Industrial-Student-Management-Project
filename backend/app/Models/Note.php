<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Note extends Model
{
    use HasFactory;

    protected $primaryKey = 'note_id';

    public $incrementing = true;

    protected $table = 'notes';

    protected $fillable = [
        'notable_type',
        'notable_id',
        'year_id',
        'created_by',
        'content',
        'tags',
        'category',
        'is_important',
    ];

    protected $casts = [
        'is_important' => 'boolean',
        'tags' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    /**
     * Get the parent notable model (student, module, track, or null for general).
     */
    public function notable(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * Get the admin who created this note
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by', 'user_id');
    }

    /**
     * Get the academic year this note belongs to
     */
    public function academicYear(): BelongsTo
    {
        return $this->belongsTo(AcademicYear::class, 'year_id', 'year_id');
    }

    /**
     * Scope to filter by entity type
     */
    public function scopeForEntity($query, string $type, ?string $id = null)
    {
        $query->where('notable_type', $type);
        if ($id !== null) {
            $query->where('notable_id', $id);
        }

        return $query;
    }

    /**
     * Scope for general notes (no entity)
     */
    public function scopeGeneral($query)
    {
        return $query->where('notable_type', 'general')
            ->whereNull('notable_id');
    }

    /**
     * Scope to filter by category
     */
    public function scopeByCategory($query, string $category)
    {
        return $query->where('category', $category);
    }

    /**
     * Scope to filter by tags
     */
    public function scopeWithTag($query, string $tag)
    {
        return $query->whereJsonContains('tags', $tag);
    }

    /**
     * Scope for important notes
     */
    public function scopeImportant($query)
    {
        return $query->where('is_important', true);
    }

    /**
     * Scope to filter by academic year
     */
    public function scopeForYear($query, $yearId)
    {
        return $query->where('year_id', $yearId);
    }
}
