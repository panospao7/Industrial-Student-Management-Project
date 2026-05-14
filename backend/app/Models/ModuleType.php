<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ModuleType extends Model
{
    use HasFactory;

    protected $primaryKey = 'type_id';

    public $incrementing = true;

    protected $fillable = [
        'type_name',
        'description',
    ];

    public $timestamps = false;

    // Constants for type names
    const COMMON_ALL = 'COMMON_ALL';

    const CORE = 'CORE';

    const OPTIONAL = 'OPTIONAL';

    const REPLACEMENT_OPTIONAL = 'REPLACEMENT_OPTIONAL';
}
