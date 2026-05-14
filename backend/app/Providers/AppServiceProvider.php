<?php

namespace App\Providers;

use App\Models\Module;
use App\Models\Note;
use App\Models\Track;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Schema::defaultStringLength(191);

        /**
         * Morph map for polymorphic relations.
         *
         * This ensures our string types like 'student', 'module', 'track'
         * correctly resolve to their underlying Eloquent models when using
         * morphTo / morphMany, e.g. for notes.
         */
        Relation::morphMap([
            'student' => User::class,
            'module' => Module::class,
            'track' => Track::class,
            // For general notes, map to Note itself so morphTo doesn't try to
            // resolve a non-existent "general" class. notable_id is null in
            // this case so no actual related model is loaded.
            'general' => Note::class,
        ]);
    }
}
