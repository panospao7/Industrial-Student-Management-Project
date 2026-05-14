<?php

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StatisticsController extends Controller
{
    public function overview(Request $request): JsonResponse
    {
        $yearIdParam = $request->input('year_id');
        if ($yearIdParam) {
            $currentYear = DB::table('academic_years')->where('year_id', $yearIdParam)->first();
        } else {
            $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        }

        if (! $currentYear) {
            return response()->json([
                'message' => 'No active academic year found',
                'data' => [],
            ]);
        }

        $yearId = $currentYear->year_id;
        $maxModules = $currentYear->max_modules_per_student ?? 10;

        // Get enrollment status and deadline
        $enrollmentStatus = $this->getEnrollmentStatus();

        // For historical years, enrollment is always closed regardless of global setting
        if (! $currentYear->is_current) {
            $enrollmentStatus['status'] = 'closed';
            $enrollmentStatus['isOpen'] = false;
        }

        // Get relevant student IDs for this year (active or archived)
        $activeStudentIds = DB::table('intake_students')
            ->where('year_id', $yearId)
            ->pluck('user_id')
            ->toArray();

        $studentsRaw = DB::table('intake_students as i')
            ->leftJoin('users as u', 'u.user_id', '=', 'i.user_id')
            ->leftJoin('student_track_preferences as sts', function ($join) use ($yearId) {
                $join->on('sts.user_id', '=', 'i.user_id')
                    ->where('sts.preference_rank', 1)
                    ->where('sts.status', 'submitted')
                    ->where('sts.year_id', '=', $yearId);
            })
            ->leftJoin('tracks as t', 't.track_id', '=', 'sts.track_id')
            ->select(
                'i.intake_id',
                'i.user_id',
                'i.email',
                'u.registration_number',
                'u.first_name',
                'u.last_name',
                't.track_name'
            )
            ->where('i.year_id', $yearId)
            ->get();

        // Get primary track status (preference_rank = 1)
        $primaryTrackStatus = DB::table('student_track_preferences')
            ->where('year_id', $yearId)
            ->whereIn('user_id', $activeStudentIds)
            ->where('preference_rank', 1)
            ->pluck('status', 'user_id')
            ->toArray();

        // Get all submitted track preferences (any rank)
        $hasSubmittedTracks = DB::table('student_track_preferences')
            ->where('year_id', $yearId)
            ->where('status', 'submitted')
            ->whereIn('user_id', $activeStudentIds)
            ->pluck('user_id')
            ->toArray();

        // Get submitted module counts
        $submittedModuleCounts = DB::table('student_module_preferences')
            ->where('status', 'submitted')
            ->where('year_id', $yearId)
            ->whereIn('user_id', $activeStudentIds)
            ->groupBy('user_id')
            ->select('user_id', DB::raw('COUNT(*) as total'))
            ->pluck('total', 'user_id');

        // Check for draft preferences (any)
        $hasDraftTracks = DB::table('student_track_preferences')
            ->where('year_id', $yearId)
            ->where('status', 'draft')
            ->whereIn('user_id', $activeStudentIds)
            ->pluck('user_id')
            ->toArray();

        $hasDraftModules = DB::table('student_module_preferences')
            ->where('year_id', $yearId)
            ->where('status', 'draft')
            ->whereIn('user_id', $activeStudentIds)
            ->pluck('user_id')
            ->toArray();

        $totalStudents = $studentsRaw->count();

        $complete = 0;
        $inProgress = 0;
        $notStarted = 0;

        $students = $studentsRaw->map(function ($student) use ($primaryTrackStatus, $hasSubmittedTracks, $submittedModuleCounts, $hasDraftTracks, $hasDraftModules, $maxModules, &$complete, &$inProgress, &$notStarted) {
            $trackStatus = $primaryTrackStatus[$student->user_id] ?? null;
            $hasTrack = in_array($student->user_id, $hasSubmittedTracks);
            $moduleCount = $submittedModuleCounts[$student->user_id] ?? 0;
            $hasDraft = in_array($student->user_id, $hasDraftTracks) || in_array($student->user_id, $hasDraftModules);
            $hasAnyActivity = $trackStatus !== null || $moduleCount > 0 || $hasDraft;

            if ($trackStatus === 'submitted' && $moduleCount > 0 && ! $hasDraft) {
                $status = 'complete';
                $complete++;
            } elseif ($hasAnyActivity) {
                $status = 'in_progress';
                $inProgress++;
            } else {
                $status = 'not_started';
                $notStarted++;
            }

            $fullName = trim(($student->first_name ?? '').' '.($student->last_name ?? ''));

            return [
                'id' => $student->user_id ?? (string) $student->intake_id,
                'registration_number' => $student->registration_number ?? null,
                'name' => $fullName !== '' ? $fullName : $student->email,
                'email' => $student->email,
                'track' => $student->track_name ?? 'N/A',
                'modulesSubmitted' => $moduleCount,
                'modulesRequired' => $maxModules,
                'trackStatus' => $trackStatus,
                'hasDraft' => $hasDraft,
                'status' => $status,
            ];
        })->values();

        $trackDistribution = DB::table('student_track_preferences as sts')
            ->join('tracks as t', 't.track_id', '=', 'sts.track_id')
            ->where('sts.preference_rank', 1)
            ->where('sts.status', 'submitted')
            ->where('sts.year_id', $yearId)
            ->whereIn('sts.user_id', $activeStudentIds)
            ->select('t.track_id', 't.track_name', 't.track_code', 't.min_students', 't.color_hex', DB::raw('COUNT(*) as total'))
            ->groupBy('t.track_id', 't.track_name', 't.track_code', 't.min_students', 't.color_hex')
            ->orderByDesc('total')
            ->get()
            ->map(function ($row) {
                return [
                    'trackId' => $row->track_id,
                    'name' => $row->track_name ?? 'Unassigned',
                    'code' => $row->track_code,
                    'value' => (int) $row->total,
                    'color' => $row->color_hex,
                    'minRequired' => $row->min_students ?? 5,
                    'isLowEnrollment' => $row->total < ($row->min_students ?? 5),
                ];
            });

        // Get each student's primary track
        $studentTracks = DB::table('student_track_preferences')
            ->where('preference_rank', 1)
            ->where('status', 'submitted')
            ->where('year_id', $yearId)
            ->whereIn('user_id', $activeStudentIds)
            ->select('user_id', 'track_id')
            ->get()
            ->keyBy('user_id');

        // Get all track -> module type mappings for this year
        $trackModuleTypes = DB::table('track_modules')
            ->join('module_types', 'track_modules.module_type_id', '=', 'module_types.type_id')
            ->where('track_modules.year_id', $yearId)
            ->select('track_modules.track_id', 'track_modules.module_id', 'module_types.type_name')
            ->get()
            ->groupBy('track_id');

        // Get COMMON modules by code pattern
        $commonModuleIds = DB::table('modules')
            ->where('module_code', 'LIKE', '%COMMON%')
            ->pluck('module_id')
            ->toArray();

        // For each module, count unique students (not enrollments)
        // A module can be CORE for some students, OPTIONAL for others
        $moduleCounts = [];

        // First: count students who have each module as CORE (via their track)
        foreach ($studentTracks as $userId => $student) {
            $trackId = $student->track_id;
            $trackModules = $trackModuleTypes->get($trackId) ?? collect();

            // Get CORE module IDs for this track
            $coreModuleIds = $trackModules
                ->filter(fn ($m) => $m->type_name === 'CORE')
                ->pluck('module_id')
                ->toArray();

            // Add this student to CORE count for each module
            foreach ($coreModuleIds as $moduleId) {
                if (! isset($moduleCounts[$moduleId])) {
                    $moduleCounts[$moduleId] = ['core' => [], 'optional' => []];
                }
                if (! in_array($userId, $moduleCounts[$moduleId]['core'])) {
                    $moduleCounts[$moduleId]['core'][] = $userId;
                }
            }
        }

        // Second: count students who explicitly selected each module as OPTIONAL
        // Only count up to the required amount for their primary track
        $optionalPrefs = DB::table('student_module_preferences as smp')
            ->join('student_track_preferences as stp', function ($join) use ($yearId) {
                $join->on('stp.user_id', '=', 'smp.user_id')
                    ->on('stp.track_id', '=', 'smp.track_id')
                    ->where('stp.preference_rank', 1)
                    ->where('stp.status', 'submitted')
                    ->where('stp.year_id', $yearId);
            })
            ->leftJoin('track_selection_rules as tsr', function ($join) use ($yearId) {
                $join->on('tsr.track_id', '=', 'stp.track_id')
                    ->where('tsr.year_id', $yearId)
                    ->where(function ($q) {
                        $q->where('tsr.selection_group', 1)
                            ->orWhereNull('tsr.selection_group');
                    });
            })
            ->where('smp.status', 'submitted')
            ->where('smp.year_id', $yearId)
            ->where('smp.category', 'mandatory') // Exclude explicit fallbacks
            ->whereRaw('smp.preference_rank <= COALESCE(tsr.min_required, 2)') // Only count up to required amount
            ->whereIn('smp.user_id', $activeStudentIds)
            ->select('smp.user_id', 'smp.module_id')
            ->get();

        foreach ($optionalPrefs as $pref) {
            $userId = $pref->user_id;
            $moduleId = $pref->module_id;

            if (! isset($moduleCounts[$moduleId])) {
                $moduleCounts[$moduleId] = ['core' => [], 'optional' => []];
            }

            // Only add to optional if not already counted as core for this student
            if (! in_array($userId, $moduleCounts[$moduleId]['core'])) {
                if (! in_array($userId, $moduleCounts[$moduleId]['optional'])) {
                    $moduleCounts[$moduleId]['optional'][] = $userId;
                }
            }
        }

        // Get module info from the year's curriculum snapshot (track_modules)
        $modules = DB::table('modules')
            ->join('track_modules', 'modules.module_id', '=', 'track_modules.module_id')
            ->where('track_modules.year_id', $yearId)
            ->distinct()
            ->select('modules.module_id', 'modules.module_code', 'modules.module_name', 'modules.min_capacity')
            ->get();

        $modulePopularity = $modules->map(function ($module) use ($moduleCounts) {
            $moduleId = $module->module_id;
            $coreStudents = $moduleCounts[$moduleId]['core'] ?? [];
            $optionalStudents = $moduleCounts[$moduleId]['optional'] ?? [];
            $isCommon = stripos($module->module_code, 'COMMON') !== false;
            $minCapacity = $module->min_capacity ?? 5;

            $totalStudents = count($coreStudents) + count($optionalStudents);

            return [
                'moduleId' => $module->module_id,
                'code' => $module->module_code,
                'name' => $module->module_name.' (min: '.$minCapacity.')',
                'enrolled' => $totalStudents,
                'coreCount' => count($coreStudents),
                'optionalCount' => count($optionalStudents),
                'isCommon' => $isCommon,
                'minCapacity' => $module->min_capacity ?? 5,
                'isLowEnrollment' => $totalStudents < ($module->min_capacity ?? 5),
            ];
        })
            ->filter(fn ($m) => $m['enrolled'] > 0)
            ->sortByDesc('enrolled')
            ->take(15)
            ->values();

        $recentActivity = DB::table('student_module_preferences as sms')
            ->join('modules as m', 'm.module_id', '=', 'sms.module_id')
            ->join('users as u', 'u.user_id', '=', 'sms.user_id')
            ->select(
                'sms.updated_at as selected_at',
                'u.first_name',
                'u.last_name',
                'm.module_name'
            )
            ->where('sms.status', 'submitted')
            ->where('sms.category', 'mandatory')
            ->where('sms.year_id', $yearId)
            ->whereIn('sms.user_id', $activeStudentIds)
            ->orderByDesc('sms.updated_at')
            ->limit(10)
            ->get()
            ->map(function ($row) {
                $fullName = trim(($row->first_name ?? '').' '.($row->last_name ?? ''));

                return [
                    'name' => $fullName !== '' ? $fullName : 'Unknown Student',
                    'module' => $row->module_name,
                    'selectedAt' => $row->selected_at,
                ];
            });

        // Low enrollment summary
        $lowEnrollmentTracks = $trackDistribution->filter(fn ($t) => $t['isLowEnrollment'])->count();
        $lowEnrollmentModules = $modulePopularity->filter(fn ($m) => $m['isLowEnrollment'])->count();

        return response()->json([
            'data' => [
                'year' => [
                    'yearId' => $yearId,
                    'yearLabel' => $currentYear->year_label,
                    'isCurrent' => $currentYear->is_current ?? false,
                ],
                'enrollment' => $enrollmentStatus,
                'totals' => [
                    'totalStudents' => $totalStudents,
                    'complete' => $complete,
                    'inProgress' => $inProgress,
                    'notStarted' => $notStarted,
                    'pending' => $inProgress + $notStarted,
                    'completionRate' => $totalStudents > 0 ? round(($complete / $totalStudents) * 100, 1) : 0,
                ],
                'trackDistribution' => $trackDistribution,
                'modulePopularity' => $modulePopularity,
                'recentActivity' => $recentActivity,
                'lowEnrollmentSummary' => [
                    'tracksBelowMinimum' => $lowEnrollmentTracks,
                    'modulesBelowMinimum' => $lowEnrollmentModules,
                    'hasIssues' => $lowEnrollmentTracks > 0 || $lowEnrollmentModules > 0,
                ],
            ],
        ]);
    }

    private function getEnrollmentStatus(): array
    {
        $status = DB::table('system_configuration')
            ->where('config_key', 'enrollment_status')
            ->value('config_value') ?? 'closed';

        $deadline = DB::table('system_configuration')
            ->where('config_key', 'enrollment_deadline')
            ->value('config_value');

        $isClosedByDeadline = false;
        $daysRemaining = null;

        if ($deadline) {
            try {
                $deadlineDate = Carbon::parse($deadline);
                $now = Carbon::now();

                if ($deadlineDate->isPast()) {
                    $isClosedByDeadline = true;
                    if ($status === 'open') {
                        $status = 'closed';
                    }
                } else {
                    $daysRemaining = $now->diffInDays($deadlineDate, false);
                }
            } catch (\Exception $e) {
                // Invalid date format
            }
        }

        return [
            'status' => $status,
            'isOpen' => $status === 'open',
            'deadline' => $deadline,
            'daysRemaining' => $daysRemaining,
            'isClosedByDeadline' => $isClosedByDeadline,
        ];
    }

    public function yoyComparison(Request $request): JsonResponse
    {
        $baseYearIdParam = $request->input('base_year_id');

        $baseYear = null;
        if ($baseYearIdParam) {
            $baseYear = DB::table('academic_years')->where('year_id', $baseYearIdParam)->first();
        } else {
            $baseYear = DB::table('academic_years')->where('is_current', true)->first();
        }

        if (! $baseYear) {
            return response()->json([
                'message' => 'No active base academic year found',
                'data' => [],
            ]);
        }

        // Get the base year and the 2 immediately preceding years based on start_date
        $years = DB::table('academic_years')
            ->where('start_date', '<=', $baseYear->start_date)
            ->orderByDesc('start_date')
            ->limit(3)
            ->get()
            // We reverse so it goes chronologically (oldest to newest) for charting
            ->reverse()
            ->values();

        $yearIds = $years->pluck('year_id')->toArray();

        // 1. Total Enrollments per year
        $enrollmentCounts = DB::table('intake_students')
            ->whereIn('year_id', $yearIds)
            ->groupBy('year_id')
            ->select('year_id', DB::raw('COUNT(*) as total'))
            ->pluck('total', 'year_id');

        // 2. Completion rates per year
        // To build the completion logic we need Active Students, Primary Tracks Submitted,
        // Modules Submitted, and Draft presence. Since we need it per year, we run
        // aggregated checks or fetch the raw statuses to mimic the overview endpoint.
        $activeStudentsByYear = DB::table('intake_students')
            ->whereIn('year_id', $yearIds)
            ->select('year_id', 'user_id')
            ->get()
            ->groupBy('year_id');

        $primaryTrackStatusByYearAndUser = DB::table('student_track_preferences')
            ->whereIn('year_id', $yearIds)
            ->where('preference_rank', 1)
            ->select('year_id', 'user_id', 'status')
            ->get()
            ->groupBy(function ($item) {
                return $item->year_id.'_'.$item->user_id;
            });

        $submittedModuleCountsByYearAndUser = DB::table('student_module_preferences')
            ->whereIn('year_id', $yearIds)
            ->where('status', 'submitted')
            ->select('year_id', 'user_id', DB::raw('COUNT(*) as total'))
            ->groupBy('year_id', 'user_id')
            ->get()
            ->groupBy(function ($item) {
                return $item->year_id.'_'.$item->user_id;
            });

        $draftTracksByYearAndUser = DB::table('student_track_preferences')
            ->whereIn('year_id', $yearIds)
            ->where('status', 'draft')
            ->select('year_id', 'user_id')
            ->get()
            ->groupBy(function ($item) {
                return $item->year_id.'_'.$item->user_id;
            });

        $draftModulesByYearAndUser = DB::table('student_module_preferences')
            ->whereIn('year_id', $yearIds)
            ->where('status', 'draft')
            ->select('year_id', 'user_id')
            ->get()
            ->groupBy(function ($item) {
                return $item->year_id.'_'.$item->user_id;
            });

        $yoyData = [];

        foreach ($years as $year) {
            $yId = $year->year_id;

            $activeStudents = $activeStudentsByYear->get($yId, collect());
            $totalStudents = $activeStudents->count();

            $complete = 0;
            $pending = 0;

            foreach ($activeStudents as $student) {
                $uid = $student->user_id;
                $key = $yId.'_'.$uid;

                $trackStatusObj = $primaryTrackStatusByYearAndUser->get($key)?->first();
                $trackStatus = $trackStatusObj ? $trackStatusObj->status : null;

                $moduleCountObj = $submittedModuleCountsByYearAndUser->get($key)?->first();
                $moduleCount = $moduleCountObj ? $moduleCountObj->total : 0;

                $hasDraft = $draftTracksByYearAndUser->has($key) || $draftModulesByYearAndUser->has($key);

                if ($trackStatus === 'submitted' && $moduleCount > 0 && ! $hasDraft) {
                    $complete++;
                } else {
                    $pending++;
                }
            }

            // Track Distribution
            $trackDistribution = DB::table('student_track_preferences as sts')
                ->join('tracks as t', 't.track_id', '=', 'sts.track_id')
                ->where('sts.preference_rank', 1)
                ->where('sts.status', 'submitted')
                ->where('sts.year_id', $yId)
                ->whereIn('sts.user_id', $activeStudents->pluck('user_id')->toArray() ?: [0])
                ->select('t.track_id', 't.track_name', 't.track_code', 't.color_hex', DB::raw('COUNT(*) as total'))
                ->groupBy('t.track_id', 't.track_name', 't.track_code', 't.color_hex')
                ->orderByDesc('total')
                ->get()
                ->map(function ($row) {
                    return [
                        'trackId' => $row->track_id,
                        'name' => $row->track_name ?? 'Unassigned',
                        'code' => $row->track_code,
                        'value' => (int) $row->total,
                        'color' => $row->color_hex,
                    ];
                });

            // Module Distribution (Popularity) - Count unique students per module
            $moduleStudentsUniq = []; // [moduleId => [userId => true]]

            // CORE modules via track assignments
            $coreAssignments = DB::table('student_track_preferences as stp')
                ->join('track_modules as tm', 'tm.track_id', '=', 'stp.track_id')
                ->join('module_types as mt', 'mt.type_id', '=', 'tm.module_type_id')
                ->where('stp.year_id', $yId)
                ->where('stp.preference_rank', 1)
                ->where('stp.status', 'submitted')
                ->where('mt.type_name', 'CORE')
                ->where('tm.year_id', $yId)
                ->select('tm.module_id', 'stp.user_id')
                ->get();

            foreach ($coreAssignments as $row) {
                $moduleStudentsUniq[$row->module_id][$row->user_id] = true;
            }

            // OPTIONAL modules via preferences (primary track only, exclude fallbacks)
            $optionalPrefs = DB::table('student_module_preferences as smp')
                ->join('student_track_preferences as stp', function ($join) use ($yId) {
                    $join->on('stp.user_id', '=', 'smp.user_id')
                        ->on('stp.track_id', '=', 'smp.track_id')
                        ->where('stp.year_id', $yId)
                        ->where('stp.preference_rank', 1)
                        ->where('stp.status', 'submitted');
                })
                ->leftJoin('track_selection_rules as tsr', function ($join) use ($yId) {
                    $join->on('tsr.track_id', '=', 'stp.track_id')
                        ->where('tsr.year_id', $yId)
                        ->where(function ($q) {
                            $q->where('tsr.selection_group', 1)->orWhereNull('tsr.selection_group');
                        });
                })
                ->where('smp.year_id', $yId)
                ->where('smp.status', 'submitted')
                ->where('smp.category', 'mandatory')
                ->whereRaw('smp.preference_rank <= COALESCE(tsr.min_required, 2)')
                ->select('smp.module_id', 'smp.user_id')
                ->get();

            foreach ($optionalPrefs as $row) {
                $moduleStudentsUniq[$row->module_id][$row->user_id] = true;
            }

            // Map counts and get module names
            $moduleIds = array_keys($moduleStudentsUniq);
            $moduleNames = DB::table('modules')
                ->whereIn('module_id', $moduleIds)
                ->pluck('module_name', 'module_id');

            $moduleDistribution = [];
            foreach ($moduleStudentsUniq as $mid => $users) {
                $moduleDistribution[] = [
                    'moduleId' => $mid,
                    'name' => $moduleNames[$mid] ?? 'Unknown',
                    'value' => count($users),
                ];
            }

            // Sort and take top 7 for the trend chart
            usort($moduleDistribution, fn ($a, $b) => $b['value'] <=> $a['value']);
            $moduleDistribution = array_slice($moduleDistribution, 0, 7);

            $yoyData[] = [
                'yearId' => $yId,
                'yearLabel' => $year->year_label,
                'totalStudents' => $totalStudents,
                'complete' => $complete,
                'pending' => $pending,
                'completionRate' => $totalStudents > 0 ? round(($complete / $totalStudents) * 100, 1) : 0,
                'trackDistribution' => $trackDistribution,
                'moduleDistribution' => $moduleDistribution,
            ];
        }

        return response()->json([
            'data' => [
                'trends' => $yoyData,
            ],
        ]);
    }
}
