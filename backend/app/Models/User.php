<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, HasUlids, Notifiable;

    /**
     * Use ULID primary key named user_id.
     */
    protected $primaryKey = 'user_id';

    public $incrementing = false;

    protected $keyType = 'string';

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'email',
        'first_name',
        'last_name',
        'role',
        'status',
        'google_id',
        'avatar',
        'last_login',
        'registration_number',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var array<int, string>
     */
    protected $hidden = [
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'last_login' => 'datetime',
    ];

    /**
     * Get the full name of the user
     */
    public function getNameAttribute(): string
    {
        $firstName = $this->first_name ?? '';
        $lastName = $this->last_name ?? '';
        $fullName = trim("{$firstName} {$lastName}");

        return $fullName ?: $this->email;
    }

    /**
     * Get the student's track preferences.
     */
    public function trackPreferences(): HasMany
    {
        return $this->hasMany(StudentTrackPreference::class, 'user_id', 'user_id');
    }

    /**
     * Get the student's module preferences.
     */
    public function modulePreferences(): HasMany
    {
        return $this->hasMany(StudentModulePreference::class, 'user_id', 'user_id');
    }

    /**
     * Get the student's intake records (history of enrollment).
     */
    public function intakeRecords()
    {
        return $this->hasMany(IntakeStudent::class, 'user_id');
    }
}
