<?php

namespace Database\Seeders;

use App\Models\StudentModulePreference;
use App\Models\StudentTrackPreference;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ComprehensiveSeeder extends Seeder
{
    /**
     * Comprehensive seeder that creates:
     * - Academic years (3 past + 1 current)
     * - 3 tracks with all fields
     * - 30 modules with all credentials
     * - Track-module relationships (core and optional)
     * - Track selection rules
     * - 20 students per past year (archived) + 10 students for current year
     */
    public function run(): void
    {
        // Guard against running in production — this seeder truncates tables and creates test tokens
        if (app()->environment('production')) {
            $this->command->error('ComprehensiveSeeder cannot run in production environment.');

            return;
        }

        $this->command->info('Starting comprehensive database seeding...');

        // Create academic years (3 past + 1 current)
        $years = $this->seedAcademicYears();
        $currentYearId = $years['current'];

        $this->command->info('Academic years seeded: '.implode(', ', array_keys($years)));

        // Ensure admin user exists
        $adminUserId = DB::table('users')->where('role', 'ADMIN')->value('user_id');
        if (! $adminUserId) {
            $adminUserId = Str::ulid();
            DB::table('users')->insert([
                'user_id' => $adminUserId,
                'email' => 'admin@york.cityofyork.ac',
                'first_name' => 'Admin',
                'last_name' => 'User',
                'role' => 'ADMIN',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $this->command->info('Created admin user');
        }

        // Get module type IDs
        $coreTypeId = DB::table('module_types')->where('type_name', 'CORE')->value('type_id');
        $optionalTypeId = DB::table('module_types')->where('type_name', 'OPTIONAL')->value('type_id');
        $commonTypeId = DB::table('module_types')->where('type_name', 'COMMON_ALL')->value('type_id');
        $replacementTypeId = DB::table('module_types')->where('type_name', 'REPLACEMENT_OPTIONAL')->value('type_id');

        // Seed Tracks
        $trackIds = $this->seedTracks($adminUserId);
        $this->command->info('Tracks seeded successfully');

        // Seed Modules
        $moduleIds = $this->seedModules();
        $this->command->info('30 modules seeded successfully');

        // Link modules to tracks
        $this->linkModulesToTracks($trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, $replacementTypeId, $years);
        $this->command->info('Track-module relationships created');

        // Create track selection rules
        $this->createSelectionRules($trackIds, $years);
        $this->command->info('Track selection rules created');

        // Seed students for EACH academic year
        $this->seedStudentsForYear($years['2022/2023'], '2022/2023', $trackIds, $optionalTypeId, $commonTypeId, 20, true);
        $this->seedStudentsForYear($years['2023/2024'], '2023/2024', $trackIds, $optionalTypeId, $commonTypeId, 20, true);
        $this->seedStudentsForYear($years['2024/2025'], '2024/2025', $trackIds, $optionalTypeId, $commonTypeId, 20, true);
        $this->seedStudentsForYear($currentYearId, '2025/2026', $trackIds, $optionalTypeId, $commonTypeId, 10, false);

        // Add specific test student
        $this->seedSpecificStudent($currentYearId, $trackIds, $optionalTypeId, $commonTypeId);

        // Create Sanctum API tokens for E2E testing
        $this->createE2ETokens($adminUserId, $currentYearId);

        $this->command->info('Comprehensive seeding completed!');
    }

    /**
     * Seed academic years - 3 past years + 1 current
     */
    private function seedAcademicYears(): array
    {
        $years = [
            '2022/2023' => ['start' => '2022-09-01', 'end' => '2023-06-30', 'is_current' => false],
            '2023/2024' => ['start' => '2023-09-01', 'end' => '2024-06-30', 'is_current' => false],
            '2024/2025' => ['start' => '2024-09-01', 'end' => '2025-06-30', 'is_current' => false],
            '2025/2026' => ['start' => '2025-09-01', 'end' => '2026-06-30', 'is_current' => true], // Current
        ];

        // Form starts closed: selection_open = false (sync with system_configuration.enrollment_status)
        $yearIds = [];
        foreach ($years as $label => $config) {
            $existing = DB::table('academic_years')->where('year_label', $label)->first();
            $selectionOpen = false; // Form closed by default; admin opens via Form Configuration
            if ($existing) {
                DB::table('academic_years')->where('year_id', $existing->year_id)->update([
                    'is_current' => $config['is_current'],
                    'selection_open' => $selectionOpen,
                ]);
                $yearIds[$label] = $existing->year_id;
            } else {
                $yearIds[$label] = DB::table('academic_years')->insertGetId([
                    'year_label' => $label,
                    'start_date' => $config['start'],
                    'end_date' => $config['end'],
                    'is_current' => $config['is_current'],
                    'selection_open' => $selectionOpen,
                    'allow_secondary_track' => true,
                    'max_modules_per_student' => 10,
                ]);
            }
        }

        // Ensure system_configuration.enrollment_status is 'closed' (sync with selection_open)
        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'closed']
        );

        $yearIds['current'] = $yearIds['2025/2026'];

        return $yearIds;
    }

    /**
     * Seed tracks
     */
    private function seedTracks($adminUserId): array
    {
        $this->command->info('Seeding tracks...');
        $tracks = [
            ['track_name' => 'Web Technologies', 'track_code' => 'WT', 'description' => 'Focus on modern web development technologies', 'color_hex' => '#3b82f6'],
            ['track_name' => 'AI and Data Science', 'track_code' => 'AIDS', 'description' => 'Comprehensive study of AI and ML', 'color_hex' => '#8b5cf6'],
            ['track_name' => 'Business Informatics', 'track_code' => 'BI', 'description' => 'Integration of business with IT', 'color_hex' => '#10b981'],
        ];

        $trackIds = [];
        foreach ($tracks as $track) {
            $existing = DB::table('tracks')->where('track_code', $track['track_code'])->first();
            $data = array_merge($track, ['is_general' => false, 'is_active' => true, 'created_by' => $adminUserId]);

            if ($existing) {
                DB::table('tracks')->where('track_id', $existing->track_id)->update($data);
                $trackIds[$track['track_code']] = $existing->track_id;
            } else {
                $trackIds[$track['track_code']] = DB::table('tracks')->insertGetId($data);
            }
        }

        return $trackIds;
    }

    /**
     * Seed modules
     */
    private function seedModules(): array
    {
        $this->command->info('Seeding 30 modules...');
        $modules = [
            ['CSY230301', 'Software Engineering', 'Software engineering principles', 10, 'SEMESTER_1', 5],
            ['CSY230302', 'Cloud Computing', 'Cloud infrastructure and services', 10, 'SEMESTER_1', 5],
            ['CSY230303', 'Database Systems', 'Database design and SQL', 10, 'SEMESTER_1', 5],
            ['CSY230304', 'Web Development', 'Modern web development', 10, 'SEMESTER_1', 5],
            ['CSY230305', 'Machine Learning', 'ML algorithms and applications', 15, 'SEMESTER_2', 5],
            ['CSY230306', 'Data Analytics', 'Data analysis techniques', 15, 'SEMESTER_2', 5],
            ['CSY230307', 'Business Process Management', 'BPM and optimization', 10, 'SEMESTER_1', 5],
            ['CSY230308', 'Enterprise Systems', 'ERP and integration', 10, 'SEMESTER_2', 5],
            ['CSY230309', 'Cybersecurity Fundamentals', 'Security principles', 10, 'FLEXIBLE', 5],
            ['CSY230310', 'Deep Learning', 'Neural networks and DL', 15, 'SEMESTER_2', 5],
            ['CSY230311', 'Big Data Technologies', 'Hadoop, Spark frameworks', 15, 'SEMESTER_2', 5],
            ['CSY230312', 'E-Commerce Systems', 'E-commerce platforms', 10, 'SEMESTER_1', 5],
            ['CSY230313', 'Mobile Application Development', 'iOS and Android', 10, 'SEMESTER_2', 5],
            ['CSY230314', 'User Experience Design', 'UX/UI design', 10, 'SEMESTER_1', 5],
            ['CSY230315', 'DevOps and CI/CD', 'CI/CD pipelines', 10, 'SEMESTER_2', 5],
            ['CSY230316', 'Natural Language Processing', 'NLP techniques', 15, 'SEMESTER_2', 5],
            ['CSY230317', 'Computer Vision', 'Image processing', 15, 'SEMESTER_2', 5],
            ['CSY230318', 'Data Mining', 'Data mining techniques', 15, 'SEMESTER_1', 5],
            ['CSY230319', 'Information Systems Management', 'IS strategy', 10, 'SEMESTER_1', 5],
            ['CSY230320', 'Digital Marketing Analytics', 'Marketing analytics', 10, 'SEMESTER_2', 5],
            ['CSY230321', 'Blockchain Technology', 'Blockchain fundamentals', 10, 'SEMESTER_2', 5],
            ['CSY230322', 'IoT Systems', 'IoT architecture', 10, 'SEMESTER_1', 5],
            ['CSY230323', 'Agile Project Management', 'Agile methodologies', 10, 'FLEXIBLE', 5],
            ['CSY230324', 'API Design and Development', 'RESTful APIs', 10, 'SEMESTER_1', 5],
            ['CSY230325', 'Data Warehousing', 'Data warehouse design', 15, 'SEMESTER_2', 5],
            ['CSY230326', 'Business Intelligence', 'BI tools', 10, 'SEMESTER_1', 5],
            ['CSY230327', 'Supply Chain Management Systems', 'SCM systems', 10, 'SEMESTER_2', 5],
            ['CSY230328', 'Customer Relationship Management', 'CRM systems', 10, 'SEMESTER_1', 5],
            ['CSY230329', 'Research Methods', 'Research methodologies', 10, 'FULL_YEAR', 5],
            ['CSY230330', 'Professional Development', 'Career development', 10, 'FULL_YEAR', 5],
        ];

        $moduleIds = [];
        foreach ($modules as $m) {
            $existing = DB::table('modules')->where('module_code', $m[0])->first();
            $data = [
                'module_code' => $m[0], 'module_name' => $m[1], 'description' => $m[2],
                'credits' => $m[3], 'semester' => $m[4], 'min_capacity' => $m[5], 'is_active' => true,
            ];
            if ($existing) {
                DB::table('modules')->where('module_id', $existing->module_id)->update($data);
                $moduleIds[$m[0]] = $existing->module_id;
            } else {
                $data['created_at'] = now();
                $moduleIds[$m[0]] = DB::table('modules')->insertGetId($data);
            }
        }

        return $moduleIds;
    }

    /**
     * Link modules to tracks
     */
    private function linkModulesToTracks($trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, $replacementTypeId, $years): void
    {
        $this->command->info('Linking modules to tracks...');
        DB::table('track_modules')->truncate();

        $wtId = $trackIds['WT'];
        $aidsId = $trackIds['AIDS'];
        $biId = $trackIds['BI'];

        // Extract year IDs from the years array (excluding 'current' key)
        // The years array has structure: ['2022/2023' => yearId, '2023/2024' => yearId, ..., 'current' => currentYearId]
        $yearIds = [];
        foreach ($years as $key => $yearId) {
            // Skip 'current' key, include all year label keys (they have numeric year IDs)
            if ($key !== 'current') {
                $yearIds[] = $yearId;
            }
        }
        $yearIds = array_unique($yearIds);

        foreach ($yearIds as $yearId) {
            // Web Technologies Track
            $this->attachModule($wtId, $moduleIds['CSY230301'], $coreTypeId, 1, $yearId);
            $this->attachModule($wtId, $moduleIds['CSY230304'], $coreTypeId, 2, $yearId);
            $this->attachModule($wtId, $moduleIds['CSY230302'], $coreTypeId, 3, $yearId);
            $this->attachModule($wtId, $moduleIds['CSY230303'], $optionalTypeId, 1, $yearId);
            $this->attachModule($wtId, $moduleIds['CSY230312'], $optionalTypeId, 2, $yearId);
            $this->attachModule($wtId, $moduleIds['CSY230313'], $optionalTypeId, 3, $yearId);
            $this->attachModule($wtId, $moduleIds['CSY230314'], $optionalTypeId, 4, $yearId);
            $this->attachModule($wtId, $moduleIds['CSY230315'], $optionalTypeId, 5, $yearId);
            $this->attachModule($wtId, $moduleIds['CSY230324'], $optionalTypeId, 6, $yearId);

            // AI and Data Science Track
            $this->attachModule($aidsId, $moduleIds['CSY230301'], $coreTypeId, 1, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230305'], $coreTypeId, 2, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230306'], $coreTypeId, 3, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230302'], $optionalTypeId, 1, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230303'], $optionalTypeId, 2, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230310'], $optionalTypeId, 3, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230311'], $optionalTypeId, 4, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230316'], $optionalTypeId, 5, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230317'], $optionalTypeId, 6, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230318'], $optionalTypeId, 7, $yearId);
            $this->attachModule($aidsId, $moduleIds['CSY230325'], $optionalTypeId, 8, $yearId);

            // Business Informatics Track
            $this->attachModule($biId, $moduleIds['CSY230301'], $coreTypeId, 1, $yearId);
            $this->attachModule($biId, $moduleIds['CSY230307'], $coreTypeId, 2, $yearId);
            $this->attachModule($biId, $moduleIds['CSY230308'], $coreTypeId, 3, $yearId);
            $this->attachModule($biId, $moduleIds['CSY230312'], $optionalTypeId, 1, $yearId);
            $this->attachModule($biId, $moduleIds['CSY230302'], $replacementTypeId, 2, $yearId);
            $this->attachModule($biId, $moduleIds['CSY230319'], $optionalTypeId, 3, $yearId);
            $this->attachModule($biId, $moduleIds['CSY230320'], $optionalTypeId, 4, $yearId);
            $this->attachModule($biId, $moduleIds['CSY230326'], $optionalTypeId, 5, $yearId);
            $this->attachModule($biId, $moduleIds['CSY230327'], $optionalTypeId, 6, $yearId);

            // Common modules for all tracks
            foreach ([$wtId, $aidsId, $biId] as $tid) {
                $this->attachModule($tid, $moduleIds['CSY230329'], $commonTypeId, 1, $yearId);
                $this->attachModule($tid, $moduleIds['CSY230330'], $commonTypeId, 2, $yearId);
            }
        }
    }

    /**
     * Create track selection rules
     */
    /**
     * Create track selection rules
     */
    private function createSelectionRules($trackIds, $years): void
    {
        $this->command->info('Creating track selection rules...');
        // Clear logic must be careful not to delete unless verifying (truncate is fine if reseeding whole table)
        DB::table('track_selection_rules')->truncate();

        // Extract year IDs from the years array (excluding 'current' key)
        // The years array has structure: ['2022/2023' => yearId, '2023/2024' => yearId, ..., 'current' => currentYearId]
        $cleanYearIds = [];
        foreach ($years as $key => $yearId) {
            // Skip 'current' key, include all year label keys (they have numeric year IDs)
            if ($key !== 'current') {
                $cleanYearIds[] = $yearId;
            }
        }
        $cleanYearIds = array_unique($cleanYearIds);

        foreach ($cleanYearIds as $yearId) {
            DB::table('track_selection_rules')->insert([
                ['year_id' => $yearId, 'track_id' => $trackIds['WT'], 'selection_group' => 1, 'min_required' => 2, 'rule_description' => 'Select at least 2 optional modules'],
                ['year_id' => $yearId, 'track_id' => $trackIds['AIDS'], 'selection_group' => 1, 'min_required' => 2, 'rule_description' => 'Select at least 2 optional modules'],
                ['year_id' => $yearId, 'track_id' => $trackIds['BI'], 'selection_group' => 1, 'min_required' => 1, 'rule_description' => 'Select at least 1 optional module'],
            ]);
        }
    }

    /**
     * Seed students for a specific academic year
     */
    private function seedStudentsForYear($yearId, $yearLabel, $trackIds, $optionalTypeId, $commonTypeId, $count, $isArchived): void
    {
        $this->command->info("Seeding {$count} students for {$yearLabel}".($isArchived ? ' (archived)' : ' (current)'));

        $firstNames = ['Alex', 'Emma', 'Michael', 'Sophia', 'James', 'Olivia', 'William', 'Ava', 'Benjamin', 'Isabella',
            'Daniel', 'Mia', 'Henry', 'Charlotte', 'Jack', 'Amelia', 'Oliver', 'Harper', 'Lucas', 'Evelyn'];
        $lastNames = ['Smith', 'Johnson', 'Brown', 'Davis', 'Wilson', 'Martinez', 'Anderson', 'Taylor', 'Thomas', 'Jackson',
            'White', 'Harris', 'Clark', 'Lewis', 'Young', 'Hall', 'Allen', 'King', 'Wright', 'Hill'];

        $allTrackIds = array_values($trackIds);
        $yearSuffix = str_replace('/', '', $yearLabel);

        for ($i = 0; $i < $count; $i++) {
            $firstName = $firstNames[$i % count($firstNames)];
            $lastName = $lastNames[$i % count($lastNames)];
            $email = strtolower("{$firstName}.{$lastName}.{$yearSuffix}@york.cityofyork.ac");

            // Create User
            $registrationNumber = 'REG-'.$yearSuffix.'-'.str_pad((string) ($i + 1), 5, '0', STR_PAD_LEFT);
            $existingUser = DB::table('users')->where('email', $email)->first();
            if ($existingUser) {
                $userId = $existingUser->user_id;
                // Ensure registration_number is set (e.g. for users seeded before migration)
                if (empty($existingUser->registration_number)) {
                    DB::table('users')->where('user_id', $userId)->update([
                        'registration_number' => $registrationNumber,
                        'updated_at' => now(),
                    ]);
                }
            } else {
                $userId = Str::ulid();
                DB::table('users')->insert([
                    'user_id' => $userId,
                    'registration_number' => $registrationNumber,
                    'email' => $email,
                    'first_name' => $firstName,
                    'last_name' => $lastName,
                    'role' => 'STUDENT',
                    'status' => 'ACTIVE',
                    'created_at' => now()->subMonths(rand(6, 24)),
                    'updated_at' => now(),
                ]);
            }

            // Create intake_student record
            DB::table('intake_students')->updateOrInsert(
                ['year_id' => $yearId, 'email_canonical' => strtolower(trim($email))],
                [
                    'user_id' => $userId,
                    'email' => $email,
                    'is_active' => ! $isArchived,
                    'archived_at' => $isArchived ? now()->subMonths(rand(1, 6)) : null,
                    'invited_at' => now()->subMonths(rand(8, 12)),
                    'first_login_at' => now()->subMonths(rand(6, 10)),
                    'enrollment_completed_at' => now()->subMonths(rand(4, 8)),
                    'created_at' => now()->subMonths(rand(10, 14)),
                    'updated_at' => now(),
                ]
            );

            // Delete existing preferences for this user+year
            StudentTrackPreference::where('user_id', $userId)->where('year_id', $yearId)->delete();
            StudentModulePreference::where('user_id', $userId)->where('year_id', $yearId)->delete();

            // Select 2 tracks
            $selectedTracks = collect($allTrackIds)->shuffle()->take(2);
            $primaryTrackId = $selectedTracks->first();
            $secondaryTrackId = $selectedTracks->last();

            // Create track preferences WITH year_id
            StudentTrackPreference::create([
                'user_id' => $userId,
                'track_id' => $primaryTrackId,
                'preference_rank' => 1,
                'year_id' => $yearId,
                'status' => 'submitted',
                'submitted_at' => now()->subMonths(rand(3, 8)),
            ]);

            StudentTrackPreference::create([
                'user_id' => $userId,
                'track_id' => $secondaryTrackId,
                'preference_rank' => 2,
                'year_id' => $yearId,
                'status' => 'submitted',
                'submitted_at' => now()->subMonths(rand(3, 8)),
            ]);

            // Get optional modules and create preferences WITH year_id
            foreach ([$primaryTrackId, $secondaryTrackId] as $idx => $trackId) {
                // Get this track's actual min_required from selection rules
                $selectionRule = DB::table('track_selection_rules')
                    ->where('track_id', $trackId)
                    ->where('year_id', $yearId)
                    ->first();
                $minRequired = $selectionRule?->min_required ?? 2; // Default to 2 if no rule

                $optionalModules = $this->getOptionalModuleIdsForTrack($trackId, $optionalTypeId, $commonTypeId, $yearId);
                $selected = array_slice($optionalModules, 0, min(4, count($optionalModules)));

                foreach ($selected as $rank => $moduleId) {
                    StudentModulePreference::create([
                        'user_id' => $userId,
                        'track_id' => $trackId,
                        'module_id' => $moduleId,
                        'preference_rank' => $rank + 1,
                        'category' => $rank < $minRequired ? 'mandatory' : 'extra',
                        'year_id' => $yearId,
                        'status' => 'submitted',
                        'submitted_at' => now()->subMonths(rand(3, 8)),
                    ]);
                }
            }
        }

        $this->command->info("  -> {$count} students created for {$yearLabel}");
    }

    /**
     * Attach a module to a track for a specific year
     */
    private function attachModule(int $trackId, int $moduleId, int $moduleTypeId, int $displayOrder, int $yearId): void
    {
        $coreTypeId = DB::table('module_types')->where('type_name', 'CORE')->value('type_id');
        DB::table('track_modules')->updateOrInsert(
            ['track_id' => $trackId, 'module_id' => $moduleId, 'year_id' => $yearId],
            ['module_type_id' => $moduleTypeId, 'display_order' => $displayOrder, 'is_selectable' => ($moduleTypeId !== $coreTypeId)]
        );
    }

    /**
     * Get optional module IDs for a track for a specific year
     */
    private function getOptionalModuleIdsForTrack(int $trackId, int $optionalTypeId, int $commonTypeId, int $yearId): array
    {
        $commonModuleIds = DB::table('track_modules')
            ->where('year_id', $yearId)
            ->where('module_type_id', $commonTypeId)
            ->distinct()
            ->pluck('module_id')
            ->toArray();

        return DB::table('track_modules')
            ->where('track_id', $trackId)
            ->where('year_id', $yearId)
            ->where('module_type_id', $optionalTypeId)
            ->join('modules', 'track_modules.module_id', '=', 'modules.module_id')
            ->whereNull('modules.deleted_at') // Handle soft deletes (though seeding usually has new data)
            ->where('modules.is_active', true)
            ->when(! empty($commonModuleIds), fn ($q) => $q->whereNotIn('modules.module_id', $commonModuleIds))
            ->orderBy('track_modules.display_order', 'asc')
            ->pluck('modules.module_id')
            ->toArray();
    }

    /**
     * Create Sanctum API token for E2E testing.
     *
     * Inserts plain-text-hash tokens into personal_access_tokens so that
     * E2E tests can authenticate with `Bearer test-admin-token` and
     * `Bearer test-student-token`.
     */
    private function createE2ETokens(string $adminUserId, int $currentYearId): void
    {
        $this->command->info('Creating E2E API tokens...');

        // Remove any previous E2E tokens
        DB::table('personal_access_tokens')
            ->where('name', 'like', 'e2e-%')
            ->delete();

        // Admin token: 'test-admin-token'
        DB::table('personal_access_tokens')->insert([
            'tokenable_type' => 'App\\Models\\User',
            'tokenable_id' => $adminUserId,
            'name' => 'e2e-admin-token',
            'token' => hash('sha256', 'test-admin-token'),
            'abilities' => '["*"]',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Student token: prefer the specific E2E test student (andoj@york.citycollege.eu), fallback to first active
        $studentUserId = DB::table('intake_students as i')
            ->join('users as u', 'u.user_id', '=', 'i.user_id')
            ->where('i.year_id', $currentYearId)
            ->where('i.is_active', true)
            ->where('u.email', 'andoj@york.citycollege.eu')
            ->value('i.user_id');

        if (! $studentUserId) {
            $studentUserId = DB::table('intake_students')
                ->where('year_id', $currentYearId)
                ->where('is_active', true)
                ->value('user_id');
        }

        if ($studentUserId) {
            // Ensure this student's intake record is clean for E2E testing
            // (updateOrInsert can sometimes leave archived_at set due to column ordering)
            DB::table('intake_students')
                ->where('user_id', $studentUserId)
                ->where('year_id', $currentYearId)
                ->update([
                    'is_active' => true,
                    'archived_at' => null,
                    'inactive_at' => null,
                    'inactive_reason' => null,
                ]);

            DB::table('personal_access_tokens')->insert([
                'tokenable_type' => 'App\\Models\\User',
                'tokenable_id' => $studentUserId,
                'name' => 'e2e-student-token',
                'token' => hash('sha256', 'test-student-token'),
                'abilities' => '["*"]',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $this->command->info('E2E tokens created for admin and student');
        } else {
            $this->command->warn('No active student found for E2E student token');
        }
    }

    /**
     * Seed a specific test student
     */
    private function seedSpecificStudent(int $yearId, array $trackIds, int $optionalTypeId, int $commonTypeId): void
    {
        $this->command->info('Seeding specific test student...');

        $email = 'andoj@york.citycollege.eu';
        $registrationNumber = 'REG-2026-TEST01';

        // Create User
        $existingUser = DB::table('users')->where('email', $email)->first();
        if ($existingUser) {
            $userId = $existingUser->user_id;
        } else {
            $userId = Str::ulid();
            DB::table('users')->insert([
                'user_id' => $userId,
                'registration_number' => $registrationNumber,
                'email' => $email,
                'first_name' => 'Test',
                'last_name' => 'Student',
                'role' => 'STUDENT',
                'status' => 'ACTIVE',
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        // Create intake_student record
        DB::table('intake_students')->updateOrInsert(
            ['year_id' => $yearId, 'email_canonical' => strtolower(trim($email))],
            [
                'user_id' => $userId,
                'email' => $email,
                'is_active' => true,
                'archived_at' => null,
                'invited_at' => now()->subWeek(),
                'first_login_at' => null,
                'enrollment_completed_at' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]
        );

        // Delete existing preferences
        StudentTrackPreference::where('user_id', $userId)->where('year_id', $yearId)->delete();
        StudentModulePreference::where('user_id', $userId)->where('year_id', $yearId)->delete();

        // Select first track as primary
        $allTrackIds = array_values($trackIds);
        $primaryTrackId = $allTrackIds[0];
        $secondaryTrackId = $allTrackIds[1];

        // Create track preferences
        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $primaryTrackId,
            'preference_rank' => 1,
            'year_id' => $yearId,
            'status' => 'draft',
        ]);

        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $secondaryTrackId,
            'preference_rank' => 2,
            'year_id' => $yearId,
            'status' => 'draft',
        ]);

        // Get optional modules for primary track
        $optionalModules = $this->getOptionalModuleIdsForTrack($primaryTrackId, $optionalTypeId, $commonTypeId, $yearId);
        $selected = array_slice($optionalModules, 0, 2);

        foreach ($selected as $rank => $moduleId) {
            StudentModulePreference::create([
                'user_id' => $userId,
                'track_id' => $primaryTrackId,
                'module_id' => $moduleId,
                'preference_rank' => $rank + 1,
                'category' => 'mandatory',
                'year_id' => $yearId,
                'status' => 'draft',
            ]);
        }

        $this->command->info("  -> Test student {$email} created");
    }
}
