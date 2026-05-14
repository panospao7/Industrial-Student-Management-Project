<?php

namespace Database\Seeders;

use App\Models\StudentModulePreference;
use App\Models\StudentTrackPreference;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class StressTestSeeder extends Seeder
{
    /**
     * Stress test seeder that creates:
     * - Edge cases for ALL scenarios
     * - Analytics coverage (low/high/zero enrollment, all statuses)
     * - All possible student states
     * - Form configuration variations
     * - Activity logs, notes, email logs
     * - Staff/Admin users
     * - Deleted tracks/modules
     *
     * Run with: php artisan db:seed --class=StressTestSeeder
     */
    public function run(): void
    {
        if (app()->environment('production')) {
            $this->command->error('StressTestSeeder cannot run in production environment.');

            return;
        }

        $this->command->info('Starting stress test seeding...');
        $this->command->warn('This will create 500+ student records with edge cases.');

        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        if (! $currentYearId) {
            $this->command->error('No current academic year found. Run ComprehensiveSeeder first.');

            return;
        }

        $yearIds = DB::table('academic_years')->pluck('year_id', 'year_label')->toArray();

        if (! isset($yearIds['2025/2026'])) {
            $this->command->error('Academic year 2025/2026 not found. Run ComprehensiveSeeder first to create required academic years.');

            return;
        }

        // Get type IDs
        $coreTypeId = DB::table('module_types')->where('type_name', 'CORE')->value('type_id');
        $optionalTypeId = DB::table('module_types')->where('type_name', 'OPTIONAL')->value('type_id');
        $commonTypeId = DB::table('module_types')->where('type_name', 'COMMON_ALL')->value('type_id');
        $replacementTypeId = DB::table('module_types')->where('type_name', 'REPLACEMENT_OPTIONAL')->value('type_id');

        // Get track IDs
        $trackIds = DB::table('tracks')->pluck('track_id', 'track_code')->toArray();
        $moduleIds = DB::table('modules')->pluck('module_id', 'module_code')->toArray();

        // Check prerequisites
        if (empty($trackIds) || count($trackIds) < 3) {
            $this->command->error('Insufficient tracks found ('.count($trackIds).'). Run ComprehensiveSeeder first to create at least 3 tracks.');

            return;
        }

        if (empty($moduleIds) || count($moduleIds) < 10) {
            $this->command->error('Insufficient modules found ('.count($moduleIds).'). Run ComprehensiveSeeder first to create at least 10 modules.');

            return;
        }

        if (empty($coreTypeId) || empty($optionalTypeId) || empty($commonTypeId)) {
            $this->command->error('Missing module types. Run migrations first.');

            return;
        }

        $this->command->info('Found '.count($trackIds).' tracks and '.count($moduleIds).' modules. Creating edge cases...');

        // Create admin/staff users
        $this->createStaffUsers();

        // Create deleted tracks/modules for edge case testing
        $this->createDeletedTracksModules($yearIds);

        // STUDENT SCENARIOS - 50 different edge cases
        $this->command->info('Creating student edge cases...');

        // 1. Students with SUBMITTED track preferences (completed enrollment)
        $this->createStudentsWithSubmittedPreferences(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            50,
            'submitted'
        );

        // 2. Students with DRAFT only (not submitted)
        $this->createStudentsWithDraftPreferences(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            30,
            'draft'
        );

        // 3. Students with NO preferences at all
        $this->createStudentsWithNoPreferences(
            $yearIds['2025/2026'],
            40,
            'no_preferences'
        );

        // 4. Students with PARTIAL module selection (track selected, some modules)
        $this->createStudentsWithPartialPreferences(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            25,
            'partial'
        );

        // 5. INACTIVE students (not archived, but inactive)
        $this->createInactiveStudents(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            20
        );

        // 6. SUSPENDED students
        $this->createSuspendedStudents(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            15
        );

        // 7. Archived students from previous years
        $this->createArchivedStudents(
            $yearIds['2024/2025'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            30
        );

        // 8. Students with PER-STUDENT FORM OVERRIDE (form opened until)
        $this->createStudentsWithFormOverrides(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            20,
            'override_open'
        );

        // 9. Students with form CLOSED override
        $this->createStudentsWithFormOverrides(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            15,
            'override_closed'
        );

        // 10. Students with ONLY primary track (no secondary)
        $this->createStudentsWithSingleTrack(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            20
        );

        // 11. Students with MAXIMUM modules selected
        $this->createStudentsWithMaxModules(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            15
        );

        // 12. Students with MINIMUM modules (exactly min_required)
        $this->createStudentsWithMinModules(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            15
        );

        // 13. Students with EXPIRED form (form_closed_until in past)
        $this->createStudentsWithExpiredForm(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            15
        );

        // 14. Students with FUTURE form open (form_open_until in future)
        $this->createStudentsWithFutureForm(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            15
        );

        // 15. Students with NO enrollment completed (enrollment_completed_at is null)
        $this->createStudentsNotCompletedEnrollment(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            25
        );

        // 16. Students INVITED but never logged in
        $this->createStudentsNeverLoggedIn(
            $yearIds['2025/2026'],
            20
        );

        // 17. Students with REPLACEMENT_OPTIONAL modules
        $this->createStudentsWithReplacementModules(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $replacementTypeId,
            $commonTypeId,
            20
        );

        // 18. Students in DIFFERENT TRACK combinations
        $this->createStudentsWithVariousTrackCombinations(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            30
        );

        // 19. Students with module DRAFTS (not submitted)
        $this->createStudentsWithModuleDrafts(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            20
        );

        // 20. Students with MIXED status (track submitted, modules draft)
        $this->createStudentsWithMixedStatus(
            $yearIds['2025/2026'],
            $trackIds,
            $moduleIds,
            $coreTypeId,
            $optionalTypeId,
            $commonTypeId,
            25
        );

        // 21-50. Fill remaining to reach 500+ with random mix
        $remaining = 500 - (
            50 + 30 + 40 + 25 + 20 + 15 + 30 + 20 + 15 + 20 +
            15 + 15 + 15 + 15 + 25 + 20 + 20 + 30 + 20 + 25
        );

        if ($remaining > 0) {
            $this->createRandomStudents(
                $yearIds['2025/2026'],
                $trackIds,
                $moduleIds,
                $coreTypeId,
                $optionalTypeId,
                $commonTypeId,
                $remaining
            );
        }

        // Create activity logs (after students exist)
        $this->createActivityLogs($yearIds, $trackIds);

        // Create admin notes (after students exist)
        $this->createStudentNotes($yearIds);

        // Create email logs (after students exist)
        $this->createEmailLogs($yearIds);

        // Update system config for analytics edge cases
        $this->updateSystemConfigForAnalytics();

        $this->command->info('Stress test seeding completed!');
        $this->command->info('Total students created: '.$this->getTotalStudentCount($yearIds['2025/2026']));
    }

    private function createStaffUsers(): void
    {
        $this->command->info('Creating staff users...');

        $staff = [
            ['email' => 'staff1@york.cityofyork.ac', 'first_name' => 'Staff', 'last_name' => 'One', 'role' => 'STAFF'],
            ['email' => 'staff2@york.cityofyork.ac', 'first_name' => 'Staff', 'last_name' => 'Two', 'role' => 'STAFF'],
            ['email' => 'superadmin@york.cityofyork.ac', 'first_name' => 'Super', 'last_name' => 'Admin', 'role' => 'SUPER_ADMIN'],
        ];

        foreach ($staff as $s) {
            $existing = DB::table('users')->where('email', $s['email'])->first();
            if (! $existing) {
                DB::table('users')->insert([
                    'user_id' => Str::ulid(),
                    'email' => $s['email'],
                    'first_name' => $s['first_name'],
                    'last_name' => $s['last_name'],
                    'role' => $s['role'],
                    'status' => 'ACTIVE',
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }

    private function createActivityLogs(array $yearIds, array $trackIds): void
    {
        $this->command->info('Creating activity logs...');

        $adminId = DB::table('users')->where('role', 'ADMIN')->value('user_id');
        $actions = [
            'student_activated', 'student_deactivated', 'student_archived', 'student_restored',
            'form_opened', 'form_closed', 'preferences_submitted', 'enrollment_completed',
            'bulk_action_performed', 'import_completed', 'override_set', 'override_removed',
        ];

        $studentIds = DB::table('users')->where('role', 'STUDENT')->limit(100)->pluck('user_id')->toArray();

        for ($i = 0; $i < 200; $i++) {
            $loggableId = ! empty($studentIds) ? $studentIds[array_rand($studentIds)] : null;
            DB::table('activity_logs')->insert([
                'performed_by' => $adminId,
                'action' => $actions[array_rand($actions)],
                'loggable_type' => 'student',
                'loggable_id' => $loggableId,
                'description' => 'Stress test log '.$i,
                'metadata' => json_encode(['year_id' => array_rand($yearIds), 'details' => 'Stress test log '.$i]),
                'created_at' => now()->subDays(rand(0, 365)),
            ]);
        }
    }

    private function createStudentNotes(array $yearIds): void
    {
        $this->command->info('Creating student notes...');

        $adminId = DB::table('users')->where('role', 'ADMIN')->value('user_id');
        $studentIds = DB::table('users')->where('role', 'STUDENT')->limit(100)->pluck('user_id')->toArray();

        $categories = ['general', 'academic', 'admin', 'follow_up', 'concern'];

        for ($i = 0; $i < 150; $i++) {
            $studentId = ! empty($studentIds) ? $studentIds[array_rand($studentIds)] : null;
            DB::table('notes')->insert([
                'notable_type' => 'student',
                'notable_id' => $studentId,
                'created_by' => $adminId,
                'category' => $categories[array_rand($categories)],
                'content' => 'Stress test note '.$i.': '.Str::random(50),
                'is_important' => rand(0, 1) === 1,
                'created_at' => now()->subDays(rand(0, 180)),
                'updated_at' => now(),
            ]);
        }
    }

    private function createEmailLogs(array $yearIds): void
    {
        $this->command->info('Creating email logs...');

        $adminId = DB::table('users')->where('role', 'ADMIN')->value('user_id');
        $studentIds = DB::table('users')->where('role', 'STUDENT')->limit(100)->pluck('user_id')->toArray();

        $templates = ['enrollment_invitation', 'reminder', 'confirmation', 'form_opened', 'form_closed', 'deadline_approaching'];

        for ($i = 0; $i < 300; $i++) {
            $studentId = ! empty($studentIds) ? $studentIds[array_rand($studentIds)] : null;
            $student = $studentId ? DB::table('users')->where('user_id', $studentId)->first() : null;

            DB::table('email_logs')->insert([
                'recipient_email' => $student?->email ?? 'test@york.cityofyork.ac',
                'recipient_name' => $student ? $student->first_name.' '.$student->last_name : 'Test Student',
                'subject' => 'Test Email '.$i,
                'template_key' => $templates[array_rand($templates)],
                'body' => 'Stress test email body '.$i,
                'sent_by' => $adminId,
                'status' => rand(0, 10) === 0 ? 'failed' : 'sent',
                'error_message' => rand(0, 10) === 0 ? 'Simulated failure' : null,
                'created_at' => now()->subDays(rand(0, 180)),
                'updated_at' => now(),
            ]);
        }
    }

    private function createDeletedTracksModules(array $yearIds): void
    {
        $this->command->info('Creating deleted tracks/modules...');

        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        // Check if already exists
        if (DB::table('tracks')->where('track_code', 'DTT')->exists()) {
            $this->command->info('Deleted track already exists, skipping...');
        } else {
            // Create a track and soft-delete it
            $deletedTrackId = DB::table('tracks')->insertGetId([
                'track_name' => 'Deleted Test Track',
                'track_code' => 'DTT',
                'description' => 'This track will be soft deleted',
                'is_general' => false,
                'created_by' => DB::table('users')->where('role', 'ADMIN')->value('user_id'),
                'created_at' => now()->subMonths(6),
                'deleted_at' => now()->subMonth(),
            ]);
        }

        // Check if module already exists
        if (DB::table('modules')->where('module_code', 'DEL999')->exists()) {
            $this->command->info('Deleted module already exists, skipping...');

            return;
        }

        // Create a module and soft-delete it
        $deletedModuleId = DB::table('modules')->insertGetId([
            'module_code' => 'DEL999',
            'module_name' => 'Deleted Test Module',
            'description' => 'This module will be soft deleted',
            'credits' => 10,
            'semester' => 'SEMESTER_1',
            'min_capacity' => 5,
            'is_active' => false,
            'created_at' => now()->subMonths(6),
            'deleted_at' => now()->subMonth(),
        ]);

        // Create track_modules for deleted track
        $coreTypeId = DB::table('module_types')->where('type_name', 'CORE')->value('type_id');
        $optionalTypeId = DB::table('module_types')->where('type_name', 'OPTIONAL')->value('type_id');

        DB::table('track_modules')->insert([
            'track_id' => $deletedTrackId,
            'module_id' => $deletedModuleId,
            'year_id' => $currentYearId,
            'module_type_id' => $optionalTypeId,
            'display_order' => 1,
            'is_selectable' => true,
        ]);
    }

    private function createStudentsWithSubmittedPreferences(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count,
        string $status
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("submitted_{$i}@york.cityofyork.ac", "REG-SUB-{$i}", $yearId);
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'submitted');
        }
    }

    private function createStudentsWithDraftPreferences(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count,
        string $status
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("draft_{$i}@york.cityofyork.ac", "REG-DRA-{$i}", $yearId);
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'draft');
        }
    }

    private function createStudentsWithNoPreferences(int $yearId, int $count, string $scenario): void
    {
        for ($i = 0; $i < $count; $i++) {
            $this->createStudentNoPreferences("none_{$i}@york.cityofyork.ac", "REG-NON-{$i}", $yearId);
        }
    }

    private function createStudentsWithPartialPreferences(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count,
        string $scenario
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("partial_{$i}@york.cityofyork.ac", "REG-PAR-{$i}", $yearId);
            $this->createPartialPreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId);
        }
    }

    private function createInactiveStudents(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("inactive_{$i}@york.cityofyork.ac", "REG-INA-{$i}", $yearId, false);
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'submitted');
        }
    }

    private function createSuspendedStudents(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("suspended_{$i}@york.cityofyork.ac", "REG-SUS-{$i}", $yearId, true, 'SUSPENDED');
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'submitted');
        }
    }

    private function createArchivedStudents(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("archived_{$i}@york.cityofyork.ac", "REG-ARC-{$i}", $yearId, false);
            DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $yearId)
                ->update(['archived_at' => now()->subMonths(rand(1, 6))]);
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'submitted');
        }
    }

    private function createStudentsWithFormOverrides(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count,
        string $type
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("override_{$type}_{$i}@york.cityofyork.ac", "REG-OVR-{$type}-{$i}", $yearId);

            if ($type === 'override_open') {
                DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->where('year_id', $yearId)
                    ->update(['form_open_until' => now()->addDays(30)]);
            } else {
                DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->where('year_id', $yearId)
                    ->update(['form_closed_until' => now()->addDays(30)]);
            }

            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'submitted');
        }
    }

    private function createStudentsWithSingleTrack(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("singletrack_{$i}@york.cityofyork.ac", "REG-SGL-{$i}", $yearId);
            $this->createSingleTrackPreference($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId);
        }
    }

    private function createStudentsWithMaxModules(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("maxmod_{$i}@york.cityofyork.ac", "REG-MAX-{$i}", $yearId);
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'submitted', 10);
        }
    }

    private function createStudentsWithMinModules(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("minmod_{$i}@york.cityofyork.ac", "REG-MIN-{$i}", $yearId);
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'submitted', 2);
        }
    }

    private function createStudentsWithExpiredForm(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("expired_{$i}@york.cityofyork.ac", "REG-EXP-{$i}", $yearId);
            DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $yearId)
                ->update(['form_closed_until' => now()->subDays(30)]);
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'submitted');
        }
    }

    private function createStudentsWithFutureForm(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("future_{$i}@york.cityofyork.ac", "REG-FUT-{$i}", $yearId);
            DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $yearId)
                ->update(['form_open_until' => now()->addDays(60)]);
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'submitted');
        }
    }

    private function createStudentsNotCompletedEnrollment(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("incomplete_{$i}@york.cityofyork.ac", "REG-INC-{$i}", $yearId);
            DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $yearId)
                ->update(['enrollment_completed_at' => null]);
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, 'draft');
        }
    }

    private function createStudentsNeverLoggedIn(int $yearId, int $count): void
    {
        for ($i = 0; $i < $count; $i++) {
            $this->createStudentNoPreferences("nologin_{$i}@york.cityofyork.ac", "REG-NLG-{$i}", $yearId, true, null, true);
        }
    }

    private function createStudentsWithReplacementModules(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $replacementTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("replace_{$i}@york.cityofyork.ac", "REG-REP-{$i}", $yearId);
            $this->createReplacementPreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $replacementTypeId, $commonTypeId);
        }
    }

    private function createStudentsWithVariousTrackCombinations(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        $trackCombos = [
            ['WT', 'AIDS'],
            ['AIDS', 'BI'],
            ['BI', 'WT'],
            ['WT', 'BI'],
            ['AIDS', 'WT'],
            ['BI', 'AIDS'],
        ];

        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("combo_{$i}@york.cityofyork.ac", "REG-CMB-{$i}", $yearId);
            $combo = $trackCombos[$i % count($trackCombos)];
            $this->createSpecificTrackCombo($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, $combo);
        }
    }

    private function createStudentsWithModuleDrafts(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("moddraft_{$i}@york.cityofyork.ac", "REG-MOD-{$i}", $yearId);
            $this->createModuleDraftsOnly($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId);
        }
    }

    private function createStudentsWithMixedStatus(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("mixed_{$i}@york.cityofyork.ac", "REG-MXD-{$i}", $yearId);
            $this->createMixedStatusPreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId);
        }
    }

    private function createRandomStudents(
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        int $count
    ): void {
        for ($i = 0; $i < $count; $i++) {
            $userId = $this->createStudent("random_{$i}@york.cityofyork.ac", "REG-RND-{$i}", $yearId);
            $status = ['submitted', 'draft', 'submitted', 'draft', 'submitted'][rand(0, 4)];
            $this->createTrackAndModulePreferences($userId, $yearId, $trackIds, $moduleIds, $coreTypeId, $optionalTypeId, $commonTypeId, $status);
        }
    }

    // Helper methods

    private function createStudent(
        string $email,
        string $registrationNumber,
        int $yearId,
        bool $isActive = true,
        ?string $userStatus = 'ACTIVE',
        bool $neverLoggedIn = false
    ): string {
        $existingUser = DB::table('users')->where('email', $email)->first();
        if ($existingUser) {
            $userId = $existingUser->user_id;
        } else {
            $userId = Str::ulid();
            $effectiveStatus = $userStatus ?? 'ACTIVE';
            DB::table('users')->insert([
                'user_id' => $userId,
                'registration_number' => $registrationNumber,
                'email' => $email,
                'first_name' => 'Student',
                'last_name' => substr($registrationNumber, -4),
                'role' => 'STUDENT',
                'status' => $effectiveStatus,
                'created_at' => now()->subMonths(rand(1, 12)),
                'updated_at' => now(),
            ]);
        }

        DB::table('intake_students')->updateOrInsert(
            ['year_id' => $yearId, 'email_canonical' => strtolower(trim($email))],
            [
                'user_id' => $userId,
                'email' => $email,
                'is_active' => $isActive,
                'archived_at' => null,
                'invited_at' => now()->subMonths(rand(1, 6)),
                'first_login_at' => $neverLoggedIn ? null : now()->subMonths(rand(1, 5)),
                'enrollment_completed_at' => $neverLoggedIn ? null : now()->subMonths(rand(1, 4)),
                'created_at' => now()->subMonths(rand(6, 12)),
                'updated_at' => now(),
            ]
        );

        return $userId;
    }

    private function createStudentNoPreferences(
        string $email,
        string $registrationNumber,
        int $yearId,
        bool $isActive = true,
        ?string $userStatus = 'ACTIVE',
        bool $neverLoggedIn = false
    ): void {
        $this->createStudent($email, $registrationNumber, $yearId, $isActive, $userStatus, $neverLoggedIn);
    }

    private function createTrackAndModulePreferences(
        string $userId,
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        string $status,
        int $maxModules = 4
    ): void {
        StudentTrackPreference::where('user_id', $userId)->where('year_id', $yearId)->delete();
        StudentModulePreference::where('user_id', $userId)->where('year_id', $yearId)->delete();

        $allTrackIds = array_values($trackIds);
        $selectedTracks = collect($allTrackIds)->shuffle()->take(2);
        $primaryTrackId = $selectedTracks->first();
        $secondaryTrackId = $selectedTracks->last();

        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $primaryTrackId,
            'preference_rank' => 1,
            'year_id' => $yearId,
            'status' => $status,
            'submitted_at' => $status === 'submitted' ? now()->subMonths(rand(1, 4)) : null,
        ]);

        if ($secondaryTrackId) {
            StudentTrackPreference::create([
                'user_id' => $userId,
                'track_id' => $secondaryTrackId,
                'preference_rank' => 2,
                'year_id' => $yearId,
                'status' => $status,
                'submitted_at' => $status === 'submitted' ? now()->subMonths(rand(1, 4)) : null,
            ]);
        }

        $selectionRule = DB::table('track_selection_rules')
            ->where('track_id', $primaryTrackId)
            ->where('year_id', $yearId)
            ->first();
        $minRequired = $selectionRule?->min_required ?? 2;

        $optionalModules = DB::table('track_modules')
            ->where('track_id', $primaryTrackId)
            ->where('year_id', $yearId)
            ->where('module_type_id', $optionalTypeId)
            ->join('modules', 'track_modules.module_id', '=', 'modules.module_id')
            ->whereNull('modules.deleted_at')
            ->where('modules.is_active', true)
            ->orderBy('track_modules.display_order')
            ->pluck('modules.module_id')
            ->toArray();

        $selectedModules = array_slice($optionalModules, 0, min($maxModules, count($optionalModules)));

        foreach ($selectedModules as $rank => $moduleId) {
            StudentModulePreference::create([
                'user_id' => $userId,
                'track_id' => $primaryTrackId,
                'module_id' => $moduleId,
                'preference_rank' => $rank + 1,
                'category' => $rank < $minRequired ? 'mandatory' : 'extra',
                'year_id' => $yearId,
                'status' => $status,
                'submitted_at' => $status === 'submitted' ? now()->subMonths(rand(1, 4)) : null,
            ]);
        }

        // Common modules
        $commonModules = DB::table('track_modules')
            ->where('track_id', $primaryTrackId)
            ->where('year_id', $yearId)
            ->where('module_type_id', $commonTypeId)
            ->pluck('module_id')
            ->toArray();

        foreach ($commonModules as $rank => $moduleId) {
            StudentModulePreference::create([
                'user_id' => $userId,
                'track_id' => $primaryTrackId,
                'module_id' => $moduleId,
                'preference_rank' => 100 + $rank,
                'category' => 'mandatory',
                'year_id' => $yearId,
                'status' => $status,
                'submitted_at' => $status === 'submitted' ? now()->subMonths(rand(1, 4)) : null,
            ]);
        }
    }

    private function createPartialPreferences(
        string $userId,
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId
    ): void {
        StudentTrackPreference::where('user_id', $userId)->where('year_id', $yearId)->delete();
        StudentModulePreference::where('user_id', $userId)->where('year_id', $yearId)->delete();

        $allTrackIds = array_values($trackIds);
        $primaryTrackId = $allTrackIds[0];

        // Track preference (submitted)
        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $primaryTrackId,
            'preference_rank' => 1,
            'year_id' => $yearId,
            'status' => 'submitted',
            'submitted_at' => now()->subMonth(),
        ]);

        // Only 1 module preference (partial)
        $optionalModules = DB::table('track_modules')
            ->where('track_id', $primaryTrackId)
            ->where('year_id', $yearId)
            ->where('module_type_id', $optionalTypeId)
            ->join('modules', 'track_modules.module_id', '=', 'modules.module_id')
            ->whereNull('modules.deleted_at')
            ->pluck('modules.module_id')
            ->toArray();

        if (! empty($optionalModules)) {
            StudentModulePreference::create([
                'user_id' => $userId,
                'track_id' => $primaryTrackId,
                'module_id' => $optionalModules[0],
                'preference_rank' => 1,
                'category' => 'mandatory',
                'year_id' => $yearId,
                'status' => 'draft',
            ]);
        }
    }

    private function createSingleTrackPreference(
        string $userId,
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId
    ): void {
        StudentTrackPreference::where('user_id', $userId)->where('year_id', $yearId)->delete();
        StudentModulePreference::where('user_id', $userId)->where('year_id', $yearId)->delete();

        $allTrackIds = array_values($trackIds);
        $primaryTrackId = $allTrackIds[0];

        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $primaryTrackId,
            'preference_rank' => 1,
            'year_id' => $yearId,
            'status' => 'submitted',
            'submitted_at' => now()->subMonth(),
        ]);
    }

    private function createReplacementPreferences(
        string $userId,
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $replacementTypeId,
        int $commonTypeId
    ): void {
        StudentTrackPreference::where('user_id', $userId)->where('year_id', $yearId)->delete();
        StudentModulePreference::where('user_id', $userId)->where('year_id', $yearId)->delete();

        $allTrackIds = array_values($trackIds);
        $selectedTracks = collect($allTrackIds)->take(2);
        $primaryTrackId = $selectedTracks->first();

        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $primaryTrackId,
            'preference_rank' => 1,
            'year_id' => $yearId,
            'status' => 'submitted',
            'submitted_at' => now()->subMonth(),
        ]);

        // Include replacement optional
        $replacementModules = DB::table('track_modules')
            ->where('track_id', $primaryTrackId)
            ->where('year_id', $yearId)
            ->where('module_type_id', $replacementTypeId)
            ->pluck('module_id')
            ->toArray();

        if (! empty($replacementModules)) {
            StudentModulePreference::create([
                'user_id' => $userId,
                'track_id' => $primaryTrackId,
                'module_id' => $replacementModules[0],
                'preference_rank' => 1,
                'category' => 'replacement',
                'year_id' => $yearId,
                'status' => 'submitted',
                'submitted_at' => now()->subMonth(),
            ]);
        }
    }

    private function createSpecificTrackCombo(
        string $userId,
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId,
        array $combo
    ): void {
        StudentTrackPreference::where('user_id', $userId)->where('year_id', $yearId)->delete();
        StudentModulePreference::where('user_id', $userId)->where('year_id', $yearId)->delete();

        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $trackIds[$combo[0]],
            'preference_rank' => 1,
            'year_id' => $yearId,
            'status' => 'submitted',
            'submitted_at' => now()->subMonth(),
        ]);

        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $trackIds[$combo[1]],
            'preference_rank' => 2,
            'year_id' => $yearId,
            'status' => 'submitted',
            'submitted_at' => now()->subMonth(),
        ]);
    }

    private function createModuleDraftsOnly(
        string $userId,
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId
    ): void {
        StudentTrackPreference::where('user_id', $userId)->where('year_id', $yearId)->delete();
        StudentModulePreference::where('user_id', $userId)->where('year_id', $yearId)->delete();

        $allTrackIds = array_values($trackIds);
        $primaryTrackId = $allTrackIds[0];

        // Track submitted
        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $primaryTrackId,
            'preference_rank' => 1,
            'year_id' => $yearId,
            'status' => 'submitted',
            'submitted_at' => now()->subMonth(),
        ]);

        // Modules are drafts
        $optionalModules = DB::table('track_modules')
            ->where('track_id', $primaryTrackId)
            ->where('year_id', $yearId)
            ->where('module_type_id', $optionalTypeId)
            ->pluck('module_id')
            ->toArray();

        foreach (array_slice($optionalModules, 0, 2) as $rank => $moduleId) {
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
    }

    private function createMixedStatusPreferences(
        string $userId,
        int $yearId,
        array $trackIds,
        array $moduleIds,
        int $coreTypeId,
        int $optionalTypeId,
        int $commonTypeId
    ): void {
        StudentTrackPreference::where('user_id', $userId)->where('year_id', $yearId)->delete();
        StudentModulePreference::where('user_id', $userId)->where('year_id', $yearId)->delete();

        $allTrackIds = array_values($trackIds);
        $primaryTrackId = $allTrackIds[0];

        // Track submitted
        StudentTrackPreference::create([
            'user_id' => $userId,
            'track_id' => $primaryTrackId,
            'preference_rank' => 1,
            'year_id' => $yearId,
            'status' => 'submitted',
            'submitted_at' => now()->subMonth(),
        ]);

        // One module submitted, one draft
        $optionalModules = DB::table('track_modules')
            ->where('track_id', $primaryTrackId)
            ->where('year_id', $yearId)
            ->where('module_type_id', $optionalTypeId)
            ->pluck('module_id')
            ->toArray();

        if (count($optionalModules) >= 2) {
            StudentModulePreference::create([
                'user_id' => $userId,
                'track_id' => $primaryTrackId,
                'module_id' => $optionalModules[0],
                'preference_rank' => 1,
                'category' => 'mandatory',
                'year_id' => $yearId,
                'status' => 'submitted',
                'submitted_at' => now()->subMonth(),
            ]);

            StudentModulePreference::create([
                'user_id' => $userId,
                'track_id' => $primaryTrackId,
                'module_id' => $optionalModules[1],
                'preference_rank' => 2,
                'category' => 'mandatory',
                'year_id' => $yearId,
                'status' => 'draft',
            ]);
        }
    }

    private function updateSystemConfigForAnalytics(): void
    {
        $this->command->info('Updating system config for analytics edge cases...');

        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_status'],
            ['config_value' => 'open']
        );

        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_start_date'],
            ['config_value' => now()->subWeek()->toDateString()]
        );

        DB::table('system_configuration')->updateOrInsert(
            ['config_key' => 'enrollment_deadline'],
            ['config_value' => now()->addWeek()->toDateString()]
        );
    }

    private function getTotalStudentCount(int $yearId): int
    {
        return DB::table('intake_students')
            ->where('year_id', $yearId)
            ->count();
    }
}
