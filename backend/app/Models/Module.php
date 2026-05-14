<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

class Module extends Model
{
    use HasFactory, SoftDeletes;

    protected $primaryKey = 'module_id';

    public $incrementing = true;

    protected $fillable = [
        'module_code',
        'module_name',
        'description',
        'credits',
        'min_capacity',
        'semester',
        'is_active',
    ];

    protected $casts = [
        'credits' => 'integer',
        'min_capacity' => 'integer',
        'is_active' => 'boolean',
        'created_at' => 'datetime',
    ];

    public $timestamps = false; // Only created_at is used, no updated_at

    /**
     * Get tracks this module belongs to via track_modules pivot
     */
    public function tracks(): BelongsToMany
    {
        return $this->belongsToMany(Track::class, 'track_modules', 'module_id', 'track_id')
            ->withPivot(['module_type_id', 'selection_group', 'display_order', 'semester', 'is_selectable', 'year_id']);
    }

    /**
     * Get the module type for this module
     */
    public function moduleType()
    {
        return $this->hasOneThrough(
            ModuleType::class,
            TrackModule::class,
            'module_id', // Foreign key on track_modules table
            'type_id', // Foreign key on module_types table
            'module_id', // Local key on modules table
            'module_type_id' // Local key on track_modules table
        );
    }

    /**
     * Get the track modules relationship (pivot records)
     */
    public function trackModules(): HasMany
    {
        return $this->hasMany(TrackModule::class, 'module_id', 'module_id');
    }

    /**
     * Check if this module is COMMON_ALL (mandatory for all tracks)
     */
    public function isCommonAll(): bool
    {
        return DB::table('track_modules')
            ->where('module_id', $this->module_id)
            ->where('module_type_id', function ($query) {
                $query->select('type_id')
                    ->from('module_types')
                    ->where('type_name', 'COMMON_ALL');
            })
            ->exists();
    }
}
