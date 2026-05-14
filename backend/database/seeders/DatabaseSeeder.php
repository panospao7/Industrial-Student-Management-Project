<?php

namespace Database\Seeders;

// use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        if (app()->environment('production')) {
            $this->command->warn('Seeding is disabled in production. Set APP_ENV to a non-production value to seed.');

            return;
        }

        $this->command->info('Starting database seeding...');

        // Comprehensive seeder that includes everything:
        // - Academic year (if needed)
        // - Admin user (if needed)
        // - 3 tracks with all fields
        // - 30 modules with all credentials
        // - Track-module relationships (core and optional)
        // - Track selection rules
        // - 10 students with completed forms (both tracks and modules)
        $this->call([
            ComprehensiveSeeder::class,
        ]);

        $this->command->info('Database seeding completed successfully!');
    }
}
