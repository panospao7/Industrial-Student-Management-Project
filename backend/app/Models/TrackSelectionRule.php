<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TrackSelectionRule extends Model
{
    use HasFactory;

    protected $primaryKey = 'rule_id';

    public $incrementing = true;

    protected $fillable = [
        'track_id',
        'selection_group',
        'min_required',
        'rule_description',
        'year_id',
    ];

    protected $casts = [
        'selection_group' => 'integer',
        'min_required' => 'integer',
    ];

    public $timestamps = false;

    public function track(): BelongsTo
    {
        return $this->belongsTo(Track::class, 'track_id', 'track_id');
    }
}
