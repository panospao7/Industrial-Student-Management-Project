<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Dynamic properties used in controllers for transformed data.
 *
 * @property bool|null $has_draft
 * @property \Illuminate\Support\Collection|null $core_modules
 * @property \Illuminate\Support\Collection|null $optional_modules
 * @property array|null $selection_rules
 * @property int|null $enrollment_count
 */
class Track extends Model
{
    use HasFactory, SoftDeletes;

    protected $primaryKey = 'track_id';

    public $incrementing = true;

    protected $fillable = [
        'track_name',
        'track_code',
        'description',
        'color_hex',
        'is_general',
        'is_active',
        'min_students',
        'draft_configuration',
        'created_by',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'is_general' => 'boolean',
        'min_students' => 'integer',
        'draft_configuration' => 'array',
        'created_at' => 'datetime',
    ];

    public $timestamps = false; // Only created_at is used, no updated_at

    /**
     * Get modules linked to this track via track_modules pivot table
     * Includes pivot data: module_type_id, selection_group, display_order, year_id
     */
    public function modules(): BelongsToMany
    {
        return $this->belongsToMany(Module::class, 'track_modules', 'track_id', 'module_id')
            ->withPivot(['module_type_id', 'selection_group', 'display_order', 'semester', 'is_selectable', 'year_id']);
    }

    /**
     * Get only CORE modules for this track (as relationship query builder)
     */
    public function coreModules(): BelongsToMany
    {
        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');

        return $this->modules()
            ->wherePivot('module_type_id', $coreTypeId);
    }

    /**
     * Get only OPTIONAL modules for this track (as relationship query builder)
     */
    public function optionalModules(): BelongsToMany
    {
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

        return $this->modules()
            ->wherePivot('module_type_id', $optionalTypeId);
    }

    /**
     * Get selection rules for this track
     */
    public function selectionRules(): HasMany
    {
        return $this->hasMany(TrackSelectionRule::class, 'track_id', 'track_id');
    }
}
