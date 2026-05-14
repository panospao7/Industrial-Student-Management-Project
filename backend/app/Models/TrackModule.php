<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TrackModule extends Model
{
    protected $table = 'track_modules';

    protected $primaryKey = 'track_module_id';

    public $incrementing = true;

    public $timestamps = false;

    protected $fillable = [
        'track_id',
        'module_id',
        'module_type_id',
        'selection_group',
        'display_order',
        'semester',
        'is_selectable',
        'year_id',
    ];

    public function track(): BelongsTo
    {
        return $this->belongsTo(Track::class, 'track_id', 'track_id');
    }

    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class, 'module_id', 'module_id');
    }

    public function moduleType(): BelongsTo
    {
        return $this->belongsTo(ModuleType::class, 'module_type_id', 'type_id');
    }
}
