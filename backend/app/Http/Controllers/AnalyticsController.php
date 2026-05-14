<?php

namespace App\Http\Controllers;

use App\Services\EnrollmentAutoTransitionService;
use App\Services\FormAccessService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class AnalyticsController extends Controller
{
    /**
     * Get current enrollment status and perform auto-transitions if needed.
     * Add ?debug=1 to include diagnostic info for auto open/close.
     */
    public function getEnrollmentStatus(Request $request): JsonResponse
    {
        // Run auto-transitions so form opens/closes based on dates (Form Config refetches every 10s)
        EnrollmentAutoTransitionService::performAutoTransitions();

        $status = DB::table('system_configuration')
            ->where('config_key', 'enrollment_status')
            ->value('config_value') ?? 'closed';

        $closedAt = DB::table('system_configuration')
            ->where('config_key', 'enrollment_closed_at')
            ->value('config_value');

        $deadline = DB::table('system_configuration')
            ->where('config_key', 'enrollment_deadline')
            ->value('config_value');

        $startDate = DB::table('system_configuration')
            ->where('config_key', 'enrollment_start_date')
            ->value('config_value');

        $updatedAt = DB::table('system_configuration')
            ->where('config_key', 'enrollment_status_updated_at')
            ->value('config_value');

        // Check if deadline has passed for UI feedback (legacy logic, kept for compatibility)
        $isClosedByDeadline = false;
        if ($deadline) {
            try {
                $deadlineDate = Carbon::parse($deadline);
                if ($deadlineDate->isPast()) {
                    $isClosedByDeadline = true;
                }
            } catch (\Exception $e) {
            }
        }

        $notifyOnAutoOpen = DB::table('system_configuration')
            ->where('config_key', 'enrollment_notify_on_auto_open')
            ->value('config_value');

        // For students, use per-student form access (allows form_open_until override)
        $user = $request->user();
        $isOpen = $status === 'open';
        if ($user && $user->role === 'STUDENT') {
            $isOpen = FormAccessService::isFormOpenForUser($user->user_id);
        }

        $data = [
            'status' => $status,
            'is_open' => $isOpen,
            'closed_at' => $closedAt,
            'start_date' => $startDate,
            'deadline' => $deadline,
            'is_closed_by_deadline' => $isClosedByDeadline,
            'status_updated_at' => $updatedAt,
            'notify_on_auto_open' => ($notifyOnAutoOpen === '1' || $notifyOnAutoOpen === 'true'),
        ];

        if ($request->query('debug') === '1') {
            $data['debug'] = EnrollmentAutoTransitionService::getDebugInfo();
        }

        return response()->json(['data' => $data]);
    }

    /**
     * Helper: upsert a system_configuration value.
     */
    private function setConfigValue(string $key, ?string $value): void
    {
        $exists = DB::table('system_configuration')->where('config_key', $key)->exists();
        if ($exists) {
            DB::table('system_configuration')->where('config_key', $key)->update(['config_value' => $value]);
        } else {
            DB::table('system_configuration')->insert(['config_key' => $key, 'config_value' => $value]);
        }
    }

    /**
     * Update enrollment status
     */
    public function updateEnrollmentStatus(Request $request): JsonResponse
    {
        // Normalize empty strings to null for optional date fields
        $input = $request->all();
        if (isset($input['start_date']) && $input['start_date'] === '') {
            $input['start_date'] = null;
        }
        if (isset($input['deadline']) && $input['deadline'] === '') {
            $input['deadline'] = null;
        }
        $request->merge($input);

        $validated = $request->validate([
            'status' => 'required|in:open,closed',
            'start_date' => 'nullable|date',
            'deadline' => 'nullable|date',
            'notify_students' => 'nullable|boolean',
        ]);

        $status = $validated['status'];
        $startDate = $validated['start_date'] ?? null;
        $deadline = $validated['deadline'] ?? null;
        $notifyStudents = $validated['notify_students'] ?? false;

        DB::beginTransaction();
        try {
            // Check if status changed
            $currentStatus = DB::table('system_configuration')
                ->where('config_key', 'enrollment_status')
                ->value('config_value');

            if ($currentStatus !== $status) {
                DB::table('system_configuration')
                    ->where('config_key', 'enrollment_status_updated_at')
                    ->update(['config_value' => now()->toDateTimeString()]);
            }

            // Update status
            DB::table('system_configuration')
                ->where('config_key', 'enrollment_status')
                ->update(['config_value' => $status]);

            // Sync with Academic Years
            DB::table('academic_years')
                ->where('is_current', true)
                ->update(['selection_open' => ($status === 'open')]);

            // Update dates and reset auto-fired flags when dates change (use setConfigValue for upsert)
            $oldStartDate = DB::table('system_configuration')->where('config_key', 'enrollment_start_date')->value('config_value');
            $oldDeadline = DB::table('system_configuration')->where('config_key', 'enrollment_deadline')->value('config_value');

            $this->setConfigValue('enrollment_start_date', $startDate);
            $this->setConfigValue('enrollment_deadline', $deadline);

            if ($startDate !== $oldStartDate) {
                $this->setConfigValue('enrollment_auto_open_fired', null);
            }
            if ($deadline !== $oldDeadline) {
                $this->setConfigValue('enrollment_auto_close_fired', null);
            }

            // Persist notify preference for auto-open/auto-close
            $this->setConfigValue('enrollment_notify_on_auto_open', $notifyStudents ? '1' : '0');

            // If closing, set closed_at timestamp
            if ($status === 'closed') {
                $existingClosedAt = DB::table('system_configuration')
                    ->where('config_key', 'enrollment_closed_at')
                    ->value('config_value');

                if (! $existingClosedAt) {
                    DB::table('system_configuration')
                        ->where('config_key', 'enrollment_closed_at')
                        ->update(['config_value' => now()->toDateTimeString()]);
                }
            } else {
                // If opening, clear closed_at
                DB::table('system_configuration')
                    ->where('config_key', 'enrollment_closed_at')
                    ->update(['config_value' => null]);
            }

            DB::commit();

            // Send email notifications if requested (after transaction committed)
            if ($notifyStudents && $currentStatus !== $status) {
                try {
                    $templateKey = $status === 'open' ? 'form_opened' : 'form_closed';
                    $template = \App\Models\EmailTemplate::getByKey($templateKey);

                    if ($template && $template->is_active) {
                        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
                        if ($yearId) {
                            $students = DB::table('users as u')
                                ->join('intake_students as i', 'u.user_id', '=', 'i.user_id')
                                ->where('u.role', 'STUDENT')
                                ->where('i.year_id', $yearId)
                                ->where('i.is_active', true)
                                ->whereNull('i.archived_at')
                                ->select('u.user_id', 'u.email', 'u.first_name', 'u.last_name')
                                ->get();

                            foreach ($students as $student) {
                                $data = [
                                    'student_name' => $student->first_name.' '.$student->last_name,
                                    'student_email' => $student->email,
                                ];
                                $rendered = $template->render($data);
                                \Illuminate\Support\Facades\Mail::to($student->email)->send(new \App\Mail\GenericTemplateMail(
                                    $rendered['subject'],
                                    $rendered['body'],
                                    $student->first_name.' '.$student->last_name,
                                    $student->email,
                                    $templateKey
                                ));
                            }
                        }
                    }
                } catch (\Exception $e) {
                    Log::error('Failed to send enrollment status notifications: '.$e->getMessage());
                    // Don't fail the request if emails fail
                }
            }

            return response()->json([
                'message' => 'Enrollment status updated successfully',
                'data' => [
                    'status' => $status,
                    'start_date' => $startDate,
                    'deadline' => $deadline,
                ],
            ]);
        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json([
                'message' => 'Failed to update enrollment status.',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    /**
     * Get active students who haven't submitted (no submission or only drafts)
     */
    public function getMissingSubmissions(): JsonResponse
    {
        // Get requested academic year or default to current
        $yearId = request('year_id');
        if ($yearId) {
            $currentYear = DB::table('academic_years')->where('year_id', $yearId)->first();
        } else {
            $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        }

        if (! $currentYear) {
            return response()->json([
                'message' => 'No active academic year found',
                'data' => [],
            ]);
        }

        // Get all active students in current year
        $activeStudents = DB::table('intake_students')
            ->join('users', 'intake_students.user_id', '=', 'users.user_id')
            ->where('intake_students.year_id', $currentYear->year_id)
            ->where('intake_students.is_active', true)
            ->select(
                'users.user_id',
                'users.registration_number',
                'users.first_name',
                'users.last_name',
                'users.email',
                'intake_students.enrollment_completed_at',
                'intake_students.form_open_until',
                'intake_students.form_closed_until'
            )
            ->get();

        // Get all submitted track preferences for current year
        $submittedTracks = DB::table('student_track_preferences')
            ->where('status', 'submitted')
            ->where('year_id', $currentYear->year_id)
            ->whereIn('user_id', $activeStudents->pluck('user_id'))
            ->select('user_id')
            ->distinct()
            ->pluck('user_id')
            ->toArray();

        // Filter to students with no submitted preferences
        $missingSubmissions = $activeStudents->filter(function ($student) use ($submittedTracks) {
            return ! in_array($student->user_id, $submittedTracks);
        })->map(function ($student) {
            $formOpenUntil = $student->form_open_until ?? null;
            $formClosedUntil = $student->form_closed_until ?? null;
            $hasFormOverride = $formOpenUntil && \Carbon\Carbon::parse($formOpenUntil)->isFuture();
            $hasFormClosedOverride = $formClosedUntil && \Carbon\Carbon::parse($formClosedUntil)->isFuture();

            return [
                'id' => $student->user_id,
                'user_id' => $student->user_id,
                'registration_number' => $student->registration_number ?? null,
                'name' => trim(($student->first_name ?? '').' '.($student->last_name ?? '')),
                'email' => $student->email,
                'enrollment_completed_at' => $student->enrollment_completed_at,
                'has_form_override' => $hasFormOverride,
                'has_form_closed_override' => $hasFormClosedOverride,
            ];
        })->values();

        return response()->json([
            'data' => $missingSubmissions,
            'meta' => [
                'total' => $missingSubmissions->count(),
                'total_active_students' => $activeStudents->count(),
            ],
        ]);
    }

    /**
     * Send deadline reminders to students who haven't submitted
     */
    public function sendDeadlineReminders(): JsonResponse
    {
        // Get current academic year
        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        if (! $currentYear) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        // Get enrollment deadline
        $deadline = DB::table('system_configuration')->where('config_key', 'enrollment_deadline')->value('config_value');
        if (! $deadline) {
            return response()->json(['message' => 'No enrollment deadline set'], 400);
        }

        // Get missing submissions logic (inline to avoid content issues)
        $activeStudents = DB::table('intake_students')
            ->join('users', 'intake_students.user_id', '=', 'users.user_id')
            ->where('intake_students.year_id', $currentYear->year_id)
            ->where('intake_students.is_active', true)
            ->select('users.user_id', 'users.first_name', 'users.last_name', 'users.email')
            ->get();

        $submittedTracks = DB::table('student_track_preferences')
            ->where('status', 'submitted')
            ->where('year_id', $currentYear->year_id)
            ->whereIn('user_id', $activeStudents->pluck('user_id'))
            ->pluck('user_id')
            ->toArray();

        $missingStudents = $activeStudents->filter(function ($student) use ($submittedTracks) {
            return ! in_array($student->user_id, $submittedTracks);
        });

        if ($missingStudents->isEmpty()) {
            return response()->json([
                'message' => 'No students found with missing submissions.',
                'sent_count' => 0,
            ]);
        }

        $templateKey = 'deadline_reminder';
        $template = \App\Models\EmailTemplate::getByKey($templateKey);

        if (! $template || ! $template->is_active) {
            return response()->json(['message' => 'Deadline reminder template not found or inactive'], 500);
        }

        $sentCount = 0;
        $failedCount = 0;

        foreach ($missingStudents as $student) {
            try {
                $studentName = trim(($student->first_name ?? '').' '.($student->last_name ?? ''));
                $data = [
                    'student_name' => $studentName,
                    'student_email' => $student->email,
                    'deadline' => $deadline,
                ];
                $rendered = $template->render($data);

                \Illuminate\Support\Facades\Mail::to($student->email)->send(new \App\Mail\GenericTemplateMail(
                    $rendered['subject'],
                    $rendered['body'],
                    $studentName,
                    $student->email,
                    $templateKey
                ));

                $sentCount++;
            } catch (\Exception $e) {
                \Illuminate\Support\Facades\Log::error("Failed to send deadline reminder to {$student->email}: ".$e->getMessage());
                $failedCount++;
            }
        }

        return response()->json([
            'message' => "Reminders sent successfully: {$sentCount} sent, {$failedCount} failed.",
            'sent_count' => $sentCount,
            'failed_count' => $failedCount,
        ]);
    }

    /**
     * Get tracks and modules with low enrollment (below minimum)
     */
    public function getLowEnrollment(): JsonResponse
    {
        // Get requested academic year or default to current
        $yearId = request('year_id');
        if ($yearId) {
            $currentYear = DB::table('academic_years')->where('year_id', $yearId)->first();
        } else {
            $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        }

        if (! $currentYear) {
            return response()->json([
                'message' => 'No active academic year found',
                'data' => [],
            ]);
        }

        // Get all active students
        $activeStudentIds = DB::table('intake_students')
            ->where('year_id', $currentYear->year_id)
            ->where('intake_students.is_active', true)
            ->pluck('user_id')
            ->toArray();

        // Get submitted track preferences (primary only - preference_rank = 1) for current year
        $trackEnrollments = DB::table('student_track_preferences')
            ->where('status', 'submitted')
            ->where('preference_rank', 1)
            ->where('year_id', $currentYear->year_id)
            ->whereIn('user_id', $activeStudentIds)
            ->select('track_id', DB::raw('COUNT(*) as student_count'))
            ->groupBy('track_id')
            ->get()
            ->keyBy('track_id');

        // Get all tracks with their min_students
        $tracks = DB::table('tracks')
            ->where('is_active', true)
            ->select('track_id', 'track_name', 'track_code', 'min_students', 'color_hex')
            ->get();

        // Find low enrollment tracks
        $lowEnrollmentTracks = $tracks->filter(function ($track) use ($trackEnrollments) {
            $enrollment = $trackEnrollments->get($track->track_id);
            $studentCount = $enrollment ? $enrollment->student_count : 0;
            $minStudents = $track->min_students ?? 5;

            return $studentCount < $minStudents;
        })->map(function ($track) use ($trackEnrollments) {
            $enrollment = $trackEnrollments->get($track->track_id);
            $studentCount = $enrollment ? $enrollment->student_count : 0;

            return [
                'track_id' => $track->track_id,
                'track_name' => $track->track_name,
                'track_code' => $track->track_code,
                'color_hex' => $track->color_hex,
                'min_students' => $track->min_students ?? 5,
                'current_enrollment' => $studentCount,
                'shortfall' => max(0, ($track->min_students ?? 5) - $studentCount),
            ];
        })->values();

        // Get submitted module preferences (for optional modules) for current year
        // IMPORTANT: Only count modules from PRIMARY track AND with category 'mandatory' (not 'extra' fallbacks)
        $optionalModuleEnrollments = DB::table('student_module_preferences as smp')
            ->join('student_track_preferences as stp', function ($join) use ($currentYear) {
                $join->on('stp.user_id', '=', 'smp.user_id')
                    ->on('stp.track_id', '=', 'smp.track_id')
                    ->where('stp.preference_rank', 1) // Primary track only
                    ->where('stp.year_id', $currentYear->year_id)
                    ->where('stp.status', 'submitted');
            })
            ->leftJoin('track_selection_rules as tsr', function ($join) use ($currentYear) {
                $join->on('tsr.track_id', '=', 'stp.track_id')
                    ->where('tsr.year_id', $currentYear->year_id)
                    ->where(function ($q) {
                        $q->where('tsr.selection_group', 1)
                            ->orWhereNull('tsr.selection_group');
                    });
            })
            ->where('smp.status', 'submitted')
            ->where('smp.year_id', $currentYear->year_id)
            ->where('smp.category', 'mandatory') // Exclude explicit fallbacks
            ->whereRaw('smp.preference_rank <= COALESCE(tsr.min_required, 2)') // Only count up to required amount
            ->whereIn('smp.user_id', $activeStudentIds)
            ->select('smp.module_id', DB::raw('COUNT(DISTINCT smp.user_id) as student_count'))
            ->groupBy('smp.module_id')
            ->get()
            ->keyBy('module_id');

        // Get core module enrollments based on primary track selections for current year
        // If a student selected a track as primary, they're enrolled in that track's core modules
        $coreModuleEnrollments = DB::table('student_track_preferences')
            ->join('track_modules', function ($join) use ($currentYear) {
                $join->on('student_track_preferences.track_id', '=', 'track_modules.track_id')
                    ->where('track_modules.year_id', $currentYear->year_id);
            })
            ->join('module_types', 'track_modules.module_type_id', '=', 'module_types.type_id')
            ->where('student_track_preferences.status', 'submitted')
            ->where('student_track_preferences.preference_rank', 1)
            ->where('student_track_preferences.year_id', $currentYear->year_id)
            ->where('module_types.type_name', 'CORE')
            ->whereIn('student_track_preferences.user_id', $activeStudentIds)
            ->select('track_modules.module_id', DB::raw('COUNT(DISTINCT student_track_preferences.user_id) as student_count'))
            ->groupBy('track_modules.module_id')
            ->get()
            ->keyBy('module_id');

        // Merge optional and core module enrollments
        // Combine counts for modules that appear in both (shouldn't happen, but handle it)
        $allModuleIds = $optionalModuleEnrollments->keys()->merge($coreModuleEnrollments->keys())->unique();
        $moduleEnrollments = collect();

        foreach ($allModuleIds as $moduleId) {
            $optionalCount = $optionalModuleEnrollments->get($moduleId) ? $optionalModuleEnrollments->get($moduleId)->student_count : 0;
            $coreCount = $coreModuleEnrollments->get($moduleId) ? $coreModuleEnrollments->get($moduleId)->student_count : 0;
            $moduleEnrollments->put($moduleId, (object) [
                'module_id' => $moduleId,
                'student_count' => $optionalCount + $coreCount,
            ]);
        }

        // Only show CORE and OPTIONAL modules (exclude COMMON_ALL and REPLACEMENT_OPTIONAL)
        $excludedTypeIds = DB::table('module_types')
            ->whereIn('type_name', ['COMMON_ALL', 'REPLACEMENT_OPTIONAL'])
            ->pluck('type_id')
            ->toArray();
        $rawModuleRows = DB::table('modules')
            ->join('track_modules', 'modules.module_id', '=', 'track_modules.module_id')
            ->leftJoin('module_types', 'track_modules.module_type_id', '=', 'module_types.type_id')
            ->where('modules.is_active', true)
            ->where('track_modules.year_id', $currentYear->year_id)
            ->whereNotIn('track_modules.module_type_id', $excludedTypeIds)
            ->select('modules.module_id', 'modules.module_code', 'modules.module_name', 'modules.min_capacity', 'module_types.type_name')
            ->get();

        // A module can be CORE in one track and OPTIONAL in another; collect distinct types
        $typePriority = ['CORE' => 1, 'OPTIONAL' => 2];
        $modules = $rawModuleRows->groupBy('module_id')->map(function ($rows) use ($typePriority) {
            $base = $rows->first();
            $types = $rows->pluck('type_name')->unique()->sortBy(function ($t) use ($typePriority) {
                return $typePriority[$t] ?? 99;
            })->values()->toArray();
            $base->type_name = $types[0];
            $base->all_types = $types;

            return $base;
        });

        // Find low enrollment modules (include 0-enrollment modules so admin sees which modules nobody picked)
        $lowEnrollmentModules = $modules->filter(function ($module) use ($moduleEnrollments) {
            $enrollment = $moduleEnrollments->get($module->module_id);
            $studentCount = $enrollment ? $enrollment->student_count : 0;
            $minCapacity = $module->min_capacity ?? 5;

            return $studentCount < $minCapacity;
        })->map(function ($module) use ($moduleEnrollments) {
            $enrollment = $moduleEnrollments->get($module->module_id);
            $studentCount = $enrollment ? $enrollment->student_count : 0;

            return [
                'module_id' => $module->module_id,
                'module_code' => $module->module_code,
                'module_name' => $module->module_name,
                'module_type' => $module->type_name ?? 'OPTIONAL',
                'module_types' => $module->all_types ?? [$module->type_name ?? 'OPTIONAL'],
                'min_capacity' => $module->min_capacity ?? 5,
                'current_enrollment' => $studentCount,
                'shortfall' => max(0, ($module->min_capacity ?? 5) - $studentCount),
            ];
        })->values();

        // Get students who selected low enrollment tracks/modules
        $affectedStudents = collect();

        // Students with low enrollment tracks as primary
        $lowTrackIds = $lowEnrollmentTracks->pluck('track_id')->toArray();
        // Create a map of track_id to track_name and color for quick lookup
        $trackNameMap = $lowEnrollmentTracks->pluck('track_name', 'track_id')->toArray();
        $trackColorMap = $lowEnrollmentTracks->pluck('color_hex', 'track_id')->toArray();

        if (! empty($lowTrackIds)) {
            $studentsWithLowTracks = DB::table('student_track_preferences')
                ->join('users', 'student_track_preferences.user_id', '=', 'users.user_id')
                ->where('student_track_preferences.status', 'submitted')
                ->where('student_track_preferences.preference_rank', 1)
                ->where('student_track_preferences.year_id', $currentYear->year_id)
                ->whereIn('student_track_preferences.track_id', $lowTrackIds)
                ->whereIn('student_track_preferences.user_id', $activeStudentIds)
                ->select(
                    'users.user_id',
                    'users.registration_number',
                    'users.first_name',
                    'users.last_name',
                    'users.email',
                    'student_track_preferences.track_id'
                )
                ->get()
                ->groupBy('user_id')
                ->map(function ($prefs) use ($trackNameMap, $trackColorMap) {
                    $pref = $prefs->first();
                    $trackNames = $prefs->map(function ($pref) use ($trackNameMap) {
                        return $trackNameMap[$pref->track_id] ?? null;
                    })->filter()->values()->toArray();
                    $trackColors = $prefs->map(function ($pref) use ($trackColorMap) {
                        return $trackColorMap[$pref->track_id] ?? null;
                    })->filter()->values()->toArray();

                    return [
                        'id' => $pref->user_id,
                        'registration_number' => $pref->registration_number ?? null,
                        'name' => trim(($pref->first_name ?? '').' '.($pref->last_name ?? '')),
                        'email' => $pref->email,
                        'low_enrollment_tracks' => $trackNames,
                        'low_enrollment_track_colors' => $trackColors,
                    ];
                });

            $affectedStudents = $affectedStudents->merge($studentsWithLowTracks);
        }

        // Students with low enrollment modules
        // IMPORTANT: We need to determine module type based on each student's specific track
        $lowModuleIds = $lowEnrollmentModules->pluck('module_id')->toArray();
        $moduleNameMap = $lowEnrollmentModules->pluck('module_name', 'module_id')->toArray();

        if (! empty($lowModuleIds)) {
            // Get track info for module type lookup (current year only, normalize REPLACEMENT_OPTIONAL → OPTIONAL)
            $trackModuleTypes = DB::table('track_modules')
                ->join('module_types', 'track_modules.module_type_id', '=', 'module_types.type_id')
                ->where('track_modules.year_id', $currentYear->year_id)
                ->select('track_modules.track_id', 'track_modules.module_id', 'module_types.type_name')
                ->get()
                ->map(function ($row) {
                    if ($row->type_name === 'REPLACEMENT_OPTIONAL') {
                        $row->type_name = 'OPTIONAL';
                    }

                    return $row;
                })
                ->groupBy('track_id')
                ->map(function ($modules) {
                    return $modules->keyBy('module_id');
                });

            // Query 1: Students with low enrollment OPTIONAL modules (explicitly selected)
            $studentsWithLowOptional = DB::table('student_module_preferences as smp')
                ->join('users', 'smp.user_id', '=', 'users.user_id')
                ->join('student_track_preferences as stp', function ($join) use ($currentYear) {
                    $join->on('stp.user_id', '=', 'smp.user_id')
                        ->on('stp.track_id', '=', 'smp.track_id')
                        ->where('stp.preference_rank', 1)
                        ->where('stp.year_id', $currentYear->year_id)
                        ->where('stp.status', 'submitted');
                })
                ->where('smp.status', 'submitted')
                ->where('smp.year_id', $currentYear->year_id)
                ->where('smp.category', 'mandatory')
                ->whereIn('smp.module_id', $lowModuleIds)
                ->whereIn('smp.user_id', $activeStudentIds)
                ->select('smp.user_id', 'users.registration_number', 'smp.track_id', 'smp.module_id', 'users.first_name', 'users.last_name', 'users.email')
                ->get()
                ->groupBy('user_id')
                ->map(function ($prefs) use ($moduleNameMap, $trackModuleTypes) {
                    $pref = $prefs->first();
                    $trackId = $pref->track_id;
                    $trackModuleInfo = $trackModuleTypes->get($trackId) ?? collect();

                    $moduleNames = [];
                    $moduleTypes = [];
                    foreach ($prefs as $p) {
                        $name = $moduleNameMap[$p->module_id] ?? null;
                        if ($name) {
                            $moduleNames[] = $name;
                            $typeInfo = $trackModuleInfo->get($p->module_id);
                            $moduleTypes[] = $typeInfo ? $typeInfo->type_name : 'OPTIONAL';
                        }
                    }

                    return [
                        'id' => $pref->user_id,
                        'registration_number' => $pref->registration_number ?? null,
                        'name' => trim(($pref->first_name ?? '').' '.($pref->last_name ?? '')),
                        'email' => $pref->email,
                        'low_enrollment_modules' => array_values(array_unique($moduleNames)),
                        'low_enrollment_module_types' => array_values(array_unique($moduleTypes)),
                    ];
                });

            // Query 2: Students with low enrollment CORE modules (from track)
            $studentsWithLowCore = DB::table('student_track_preferences as stp')
                ->join('users', 'stp.user_id', '=', 'users.user_id')
                ->join('track_modules', function ($join) use ($lowModuleIds, $currentYear) {
                    $join->on('track_modules.track_id', '=', 'stp.track_id')
                        ->whereIn('track_modules.module_id', $lowModuleIds)
                        ->where('track_modules.year_id', $currentYear->year_id);
                })
                ->join('module_types', 'track_modules.module_type_id', '=', 'module_types.type_id')
                ->where('stp.preference_rank', 1)
                ->where('stp.status', 'submitted')
                ->where('stp.year_id', $currentYear->year_id)
                ->whereIn('stp.user_id', $activeStudentIds)
                ->where('module_types.type_name', 'CORE')
                ->select('stp.user_id', 'users.registration_number', 'stp.track_id', 'track_modules.module_id', 'users.first_name', 'users.last_name', 'users.email', 'module_types.type_name')
                ->get()
                ->groupBy('user_id')
                ->map(function ($prefs) use ($moduleNameMap) {
                    $pref = $prefs->first();

                    $moduleNames = [];
                    $moduleTypes = [];
                    foreach ($prefs as $p) {
                        $name = $moduleNameMap[$p->module_id] ?? null;
                        if ($name) {
                            $moduleNames[] = $name;
                            $moduleTypes[] = $p->type_name ?? 'CORE';
                        }
                    }

                    return [
                        'id' => $pref->user_id,
                        'registration_number' => $pref->registration_number ?? null,
                        'name' => trim(($pref->first_name ?? '').' '.($pref->last_name ?? '')),
                        'email' => $pref->email,
                        'low_enrollment_modules' => array_values(array_unique($moduleNames)),
                        'low_enrollment_module_types' => array_values(array_unique($moduleTypes)),
                    ];
                });

            // Merge both queries
            $allUserIds = $studentsWithLowOptional->keys()->merge($studentsWithLowCore->keys())->unique();

            foreach ($allUserIds as $userId) {
                $optData = $studentsWithLowOptional->get($userId);
                $coreData = $studentsWithLowCore->get($userId);

                $allModules = [];
                $allTypes = [];

                if ($optData) {
                    $allModules = array_merge($allModules, $optData['low_enrollment_modules']);
                    $allTypes = array_merge($allTypes, $optData['low_enrollment_module_types']);
                }
                if ($coreData) {
                    $allModules = array_merge($allModules, $coreData['low_enrollment_modules']);
                    $allTypes = array_merge($allTypes, $coreData['low_enrollment_module_types']);
                }

                $userInfo = $optData ?? $coreData;

                $studentData = [
                    'id' => $userInfo['id'],
                    'name' => $userInfo['name'],
                    'email' => $userInfo['email'],
                    'low_enrollment_modules' => array_values(array_unique($allModules)),
                    'low_enrollment_module_types' => array_values(array_unique($allTypes)),
                ];

                if ($affectedStudents->has($userId)) {
                    $existing = $affectedStudents->get($userId);
                    $existing['low_enrollment_modules'] = $studentData['low_enrollment_modules'];
                    $existing['low_enrollment_module_types'] = $studentData['low_enrollment_module_types'];
                    $affectedStudents->put($userId, $existing);
                } else {
                    $affectedStudents->put($userId, $studentData);
                }
            }
        }

        return response()->json([
            'data' => [
                'tracks' => $lowEnrollmentTracks,
                'modules' => $lowEnrollmentModules,
                'affected_students' => $affectedStudents->values(),
            ],
            'meta' => [
                'low_track_count' => $lowEnrollmentTracks->count(),
                'low_module_count' => $lowEnrollmentModules->count(),
                'affected_student_count' => $affectedStudents->count(),
            ],
        ]);
    }

    /**
     * Get students who selected a specific track (as primary)
     */
    public function getStudentsForTrack($trackId): JsonResponse
    {
        try {
            $yearId = request('year_id');
            if ($yearId) {
                $currentYear = DB::table('academic_years')->where('year_id', $yearId)->first();
            } else {
                $currentYear = DB::table('academic_years')->where('is_current', true)->first();
            }

            if (! $currentYear) {
                return response()->json([
                    'message' => 'No active academic year found',
                    'data' => [],
                ]);
            }

            // Get student IDs who participated (active or archived)
            $activeStudentIds = DB::table('intake_students')
                ->where('year_id', $currentYear->year_id)
                ->where(function ($q) {
                    $q->where('is_active', true)
                        ->orWhereNotNull('archived_at');
                })
                ->pluck('user_id')
                ->toArray();

            // Get track info
            $track = DB::table('tracks')
                ->where('track_id', $trackId)
                ->first();

            if (! $track) {
                return response()->json([
                    'message' => 'Track not found',
                    'data' => [],
                ], 404);
            }

            // Get students who selected this track as primary (preference_rank = 1) for current year
            $students = DB::table('student_track_preferences')
                ->join('users', 'student_track_preferences.user_id', '=', 'users.user_id')
                ->where('student_track_preferences.track_id', $trackId)
                ->where('student_track_preferences.status', 'submitted')
                ->where('student_track_preferences.preference_rank', 1)
                ->where('student_track_preferences.year_id', $currentYear->year_id)
                ->whereIn('student_track_preferences.user_id', $activeStudentIds)
                ->select(
                    'users.user_id',
                    'users.registration_number',
                    'users.first_name',
                    'users.last_name',
                    'users.email',
                    'student_track_preferences.preference_rank',
                    'student_track_preferences.submitted_at'
                )
                ->orderBy('users.last_name')
                ->orderBy('users.first_name')
                ->get()
                ->map(function ($student) {
                    return [
                        'id' => $student->user_id,
                        'registration_number' => $student->registration_number ?? null,
                        'name' => trim(($student->first_name ?? '').' '.($student->last_name ?? '')),
                        'email' => $student->email,
                        'preference_rank' => $student->preference_rank,
                        'submitted_at' => $student->submitted_at,
                    ];
                });

            return response()->json([
                'data' => $students,
                'meta' => [
                    'track_id' => $track->track_id,
                    'track_name' => $track->track_name,
                    'track_code' => $track->track_code,
                    'total_students' => $students->count(),
                ],
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'Error: '.$e->getMessage(),
                'data' => [],
            ], 500);
        }
    }

    /**
     * Get students who selected a specific module
     * Includes both:
     * - Students who explicitly selected this as an optional module
     * - Students enrolled via primary track selection (for CORE modules)
     */
    public function getStudentsForModule($moduleId): JsonResponse
    {
        try {
            $yearId = request('year_id');
            if ($yearId) {
                $currentYear = DB::table('academic_years')->where('year_id', $yearId)->first();
            } else {
                $currentYear = DB::table('academic_years')->where('is_current', true)->first();
            }

            if (! $currentYear) {
                return response()->json([
                    'message' => 'No active academic year found',
                    'data' => [],
                ]);
            }

            // Get student IDs who participated (active or archived)
            $activeStudentIds = DB::table('intake_students')
                ->where('year_id', $currentYear->year_id)
                ->where(function ($q) {
                    $q->where('is_active', true)
                        ->orWhereNotNull('archived_at');
                })
                ->pluck('user_id')
                ->toArray();

            // Get module info
            $module = DB::table('modules')
                ->where('module_id', $moduleId)
                ->first();

            if (! $module) {
                return response()->json([
                    'message' => 'Module not found',
                    'data' => [],
                ], 404);
            }

            // 1. Get students who explicitly selected this as an optional module
            // IMPORTANT: Only count modules from PRIMARY track AND category 'mandatory' (not 'extra' fallbacks)
            $optionalModuleStudents = DB::table('student_module_preferences as smp')
                ->join('users', 'smp.user_id', '=', 'users.user_id')
                ->join('tracks', 'smp.track_id', '=', 'tracks.track_id')
                ->join('student_track_preferences as stp', function ($join) use ($currentYear) {
                    $join->on('stp.user_id', '=', 'smp.user_id')
                        ->on('stp.track_id', '=', 'smp.track_id')
                        ->where('stp.preference_rank', 1) // Primary track only
                        ->where('stp.year_id', $currentYear->year_id)
                        ->where('stp.status', 'submitted');
                })
                ->leftJoin('track_selection_rules as tsr', function ($join) use ($currentYear) {
                    $join->on('tsr.track_id', '=', 'stp.track_id')
                        ->where('tsr.year_id', $currentYear->year_id)
                        ->where(function ($q) {
                            $q->where('tsr.selection_group', 1)
                                ->orWhereNull('tsr.selection_group');
                        });
                })
                ->where('smp.module_id', $moduleId)
                ->where('smp.status', 'submitted')
                ->where('smp.year_id', $currentYear->year_id)
                ->where('smp.category', 'mandatory') // Exclude explicit fallbacks
                ->whereRaw('smp.preference_rank <= COALESCE(tsr.min_required, 2)') // Only count up to required amount
                ->whereIn('smp.user_id', $activeStudentIds)
                ->select(
                    'users.user_id',
                    'users.registration_number',
                    'users.first_name',
                    'users.last_name',
                    'users.email',
                    'smp.track_id',
                    'tracks.track_name',
                    'tracks.track_code',
                    'smp.preference_rank',
                    'smp.category',
                    'smp.submitted_at',
                    DB::raw("'optional' as enrollment_type")
                )
                ->get();

            // 2. Get students enrolled via primary track selection (for CORE modules)
            $coreModuleStudents = DB::table('student_track_preferences')
                ->join('track_modules', function ($join) use ($currentYear) {
                    $join->on('student_track_preferences.track_id', '=', 'track_modules.track_id')
                        ->where('track_modules.year_id', $currentYear->year_id);
                })
                ->join('module_types', 'track_modules.module_type_id', '=', 'module_types.type_id')
                ->join('users', 'student_track_preferences.user_id', '=', 'users.user_id')
                ->join('tracks', 'student_track_preferences.track_id', '=', 'tracks.track_id')
                ->where('track_modules.module_id', $moduleId)
                ->where('module_types.type_name', 'CORE')
                ->where('student_track_preferences.status', 'submitted')
                ->where('student_track_preferences.preference_rank', 1)
                ->where('student_track_preferences.year_id', $currentYear->year_id)
                ->whereIn('student_track_preferences.user_id', $activeStudentIds)
                ->select(
                    'users.user_id',
                    'users.registration_number',
                    'users.first_name',
                    'users.last_name',
                    'users.email',
                    'student_track_preferences.track_id',
                    'tracks.track_name',
                    'tracks.track_code',
                    DB::raw('NULL as preference_rank'),
                    DB::raw("'core' as category"),
                    'student_track_preferences.submitted_at',
                    DB::raw("'core' as enrollment_type")
                )
                ->get();

            // Combine and deduplicate by user_id (prefer core over optional if both exist)
            $allStudents = $coreModuleStudents->merge($optionalModuleStudents)
                ->unique('user_id')
                ->sortBy([['last_name', 'asc'], ['first_name', 'asc']])
                ->values()
                ->map(function ($student) {
                    return [
                        'id' => $student->user_id,
                        'registration_number' => $student->registration_number ?? null,
                        'name' => trim(($student->first_name ?? '').' '.($student->last_name ?? '')),
                        'email' => $student->email,
                        'track_id' => $student->track_id,
                        'track_name' => $student->track_name,
                        'track_code' => $student->track_code,
                        'preference_rank' => $student->preference_rank,
                        'category' => $student->category,
                        'enrollment_type' => $student->enrollment_type,
                        'submitted_at' => $student->submitted_at,
                    ];
                });

            return response()->json([
                'data' => $allStudents,
                'meta' => [
                    'module_id' => $module->module_id,
                    'module_name' => $module->module_name,
                    'module_code' => $module->module_code,
                    'total_students' => $allStudents->count(),
                ],
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'Error: '.$e->getMessage(),
                'data' => [],
            ], 500);
        }
    }
}
