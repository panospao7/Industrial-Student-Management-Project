<?php

namespace App\Http\Controllers;

use App\Mail\GenericTemplateMail;
use App\Models\ActivityLog;
use App\Models\EmailTemplate;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class StudentController extends Controller
{
    /**
     * Get all students with their track and module selections
     */
    public function index(Request $request): JsonResponse
    {
        try {
            // Get requested academic year or default to current
            $yearId = $request->input('year_id');
            if ($yearId) {
                $currentYear = DB::table('academic_years')->where('year_id', $yearId)->first();
            } else {
                $currentYear = DB::table('academic_years')->where('is_current', true)->first();
            }

            if (! $currentYear) {
                return response()->json([
                    'message' => 'No active academic year found',
                    'data' => [],
                    'meta' => [
                        'current_page' => 1,
                        'per_page' => 50,
                        'total' => 0,
                        'last_page' => 1,
                    ],
                ]);
            }

            // Pagination parameters
            $perPage = min(max((int) $request->input('per_page', 50), 1), 200); // Between 1 and 200
            $page = max((int) $request->input('page', 1), 1);

            // Search parameter
            $search = $request->input('search', '');

            // Filter parameters
            $statusFilter = $request->input('status'); // 'completed', 'incomplete', 'not_started'
            $trackFilter = $request->input('track_id'); // Filter by track ID
            $isActiveFilter = $request->input('is_active'); // Filter by active status

            // Sorting parameters
            $sortBy = $request->input('sort_by', 'name'); // name, email, status, track, enrollment_date
            $sortOrder = $request->input('sort_order', 'asc'); // asc, desc

            // Build base query
            $query = DB::table('intake_students')
                ->leftJoin('users', 'intake_students.user_id', '=', 'users.user_id')
                ->where('intake_students.year_id', $currentYear->year_id)
                ->whereNull('intake_students.archived_at') // Exclude archived students from main list
                ->whereNotNull('users.user_id'); // Ensure user exists

            // Apply search filter
            if (! empty($search)) {
                $query->where(function ($q) use ($search) {
                    $q->where('users.first_name', 'like', "%{$search}%")
                        ->orWhere('users.last_name', 'like', "%{$search}%")
                        ->orWhere('users.email', 'like', "%{$search}%")
                        ->orWhere('users.registration_number', 'like', "%{$search}%")
                        ->orWhere('users.user_id', 'like', "%{$search}%");
                });
            }

            // Apply active status filter
            if ($isActiveFilter !== null) {
                $query->where('intake_students.is_active', (bool) $isActiveFilter);
            }

            // Apply sorting (for DB-level sorting that doesn't depend on computed fields)
            switch ($sortBy) {
                case 'email':
                    $query->orderBy('users.email', $sortOrder);
                    break;
                case 'enrollment_date':
                    $query->orderBy('intake_students.enrollment_completed_at', $sortOrder === 'asc' ? 'asc' : 'desc');
                    break;
                case 'status':
                case 'track':
                    // Will sort after we determine status/track in memory
                    $query->orderBy('users.last_name', $sortOrder);
                    break;
                case 'name':
                default:
                    $query->orderBy('users.last_name', $sortOrder)
                        ->orderBy('users.first_name', $sortOrder);
                    break;
            }

            // Fetch ALL students (without pagination) to determine status and track filters
            // This is necessary because status and track are computed from preferences
            $students = $query->select(
                'users.user_id',
                'users.registration_number',
                'users.first_name',
                'users.last_name',
                'users.email',
                'intake_students.enrollment_completed_at',
                'intake_students.is_active',
                'intake_students.inactive_reason',
                'intake_students.inactive_at',
                'intake_students.archived_at',
                'intake_students.is_partial_enrollment',
                'intake_students.form_open_until',
                'intake_students.form_closed_until'
            )
                ->get();

            // Fetch ALL track selections for these students (for status checking - includes both submitted and draft)
            $allTrackSelections = DB::table('student_track_preferences')
                ->join('tracks', 'student_track_preferences.track_id', '=', 'tracks.track_id')
                ->whereIn('student_track_preferences.user_id', $students->pluck('user_id'))
                ->where('student_track_preferences.year_id', $currentYear->year_id)
                ->select(
                    'student_track_preferences.user_id',
                    'tracks.track_id',
                    'tracks.track_name',
                    'tracks.track_code',
                    'tracks.color_hex',
                    'student_track_preferences.preference_rank',
                    'student_track_preferences.status'
                )
                ->get()
                ->groupBy('user_id');

            // Fetch ALL module selections for these students (for status checking - includes both submitted and draft)
            $allModuleSelections = DB::table('student_module_preferences')
                ->join('modules', 'student_module_preferences.module_id', '=', 'modules.module_id')
                ->whereIn('student_module_preferences.user_id', $students->pluck('user_id'))
                ->where('student_module_preferences.year_id', $currentYear->year_id)
                ->select(
                    'student_module_preferences.user_id',
                    'student_module_preferences.track_id',
                    'student_module_preferences.category',
                    'student_module_preferences.preference_rank',
                    'modules.module_id',
                    'modules.module_code',
                    'modules.module_name',
                    'modules.credits',
                    'student_module_preferences.status'
                )
                ->get()
                ->groupBy('user_id');

            // For admin display: show ALL preferences (draft + submitted) so admins can see in-progress work
            // Each preference carries a `status` field ('draft' or 'submitted') for the frontend to distinguish
            $trackSelections = $allTrackSelections;
            $moduleSelections = $allModuleSelections;

            // Fetch track modules to identify CORE and COMMON modules
            $trackModules = DB::table('track_modules')
                ->join('module_types', 'track_modules.module_type_id', '=', 'module_types.type_id')
                ->where('track_modules.year_id', $currentYear->year_id)
                ->select('track_modules.track_id', 'track_modules.module_id', 'module_types.type_name')
                ->get()
                ->groupBy('track_id');
            $commonModuleIdsForCount = $trackModules->flatten(1)->filter(fn ($r) => ($r->type_name ?? null) === 'COMMON_ALL')->pluck('module_id')->unique()->values();

            // Get track selection rules to identify fallback modules (modules selected beyond required count)
            $trackSelectionRules = DB::table('track_selection_rules')
                ->where('year_id', $currentYear->year_id)
                ->where(function ($query) {
                    $query->where('selection_group', 1)
                        ->orWhereNull('selection_group');
                })
                ->get()
                ->keyBy('track_id');

            // Transform data
            $data = $students->map(function ($student) use ($trackSelections, $moduleSelections, $allTrackSelections, $allModuleSelections, $trackModules, $currentYear, $trackSelectionRules, $commonModuleIdsForCount) {
                // For admin display: all preferences (draft + submitted); status field distinguishes them
                $tracks = $trackSelections->get($student->user_id) ?? collect();
                $modules = $moduleSelections->get($student->user_id) ?? collect();

                // For status checking: check ALL preferences (both submitted and draft) to determine if student has submitted or not
                $allTracks = $allTrackSelections->get($student->user_id) ?? collect();
                $allModules = $allModuleSelections->get($student->user_id) ?? collect();

                // Get primary and secondary tracks (prefer submitted; fall back to draft when no submission exists)
                $primaryTrack = $tracks->firstWhere('preference_rank', 1);
                $secondaryTrack = $tracks->firstWhere('preference_rank', 2);

                // Determine status based on PRIMARY track preferences (not secondary)
                $primaryTrackPrefs = $allTracks->where('preference_rank', 1);
                $primaryTrackSubmitted = $primaryTrackPrefs->where('status', 'submitted')->isNotEmpty();
                $primaryTrackDraft = $primaryTrackPrefs->where('status', 'draft')->isNotEmpty();
                $primaryTrackStatus = $primaryTrackSubmitted ? 'submitted' : ($primaryTrackDraft ? 'draft' : null);

                // Check if any modules for primary track are submitted or draft
                $primaryTrackId = $primaryTrack ? $primaryTrack->track_id : null;
                $hasPrimaryTrackModules = false;
                $primaryTrackModulesStatus = null;
                $primaryModulesAllInCurriculum = true;

                if ($primaryTrackId) {
                    // Get modules currently in the curriculum for this track
                    $primaryTrackModuleIds = $trackModules->get($primaryTrackId)?->pluck('module_id') ?? collect();

                    // Determine whether the student has any module prefs for primary track
                    // Use track_id from the preference row (not curriculum filter) so orphaned
                    // preferences are still detected — they just won't be in-curriculum.
                    $primaryTrackModulePrefs = $allModules
                        ->filter(function ($m) use ($primaryTrackId) {
                            return isset($m->track_id) && $m->track_id == $primaryTrackId;
                        });

                    $hasPrimaryTrackModules = $primaryTrackModulePrefs->isNotEmpty();

                    if ($hasPrimaryTrackModules) {
                        if ($primaryTrackModulePrefs->where('status', 'submitted')->isNotEmpty()) {
                            $primaryTrackModulesStatus = 'submitted';
                        } elseif ($primaryTrackModulePrefs->where('status', 'draft')->isNotEmpty()) {
                            $primaryTrackModulesStatus = 'draft';
                        }

                        // Check if every submitted module preference is still in the current curriculum.
                        // If any are orphaned (removed from track), the submission is no longer valid.
                        $submittedModuleIds = $primaryTrackModulePrefs
                            ->where('status', 'submitted')
                            ->pluck('module_id');
                        if ($submittedModuleIds->isNotEmpty()) {
                            $primaryModulesAllInCurriculum = $submittedModuleIds
                                ->every(fn ($id) => $primaryTrackModuleIds->contains($id));
                        }
                    }
                }

                // Determine final status
                // Status is ONLY 'success' (Complete) when preferences are actually submitted from student side
                // Check if ALL selected tracks (primary and secondary) are submitted
                $status = 'destructive'; // Not Started (default)

                // Check if primary track is submitted
                $primaryTrackFullySubmitted = ($primaryTrackStatus === 'submitted' &&
                    ($primaryTrackModulesStatus === 'submitted' || ! $hasPrimaryTrackModules) &&
                    $primaryModulesAllInCurriculum);

                if ($primaryTrackFullySubmitted) {
                    // Check secondary track if it exists
                    $secondaryTrackPrefs = $allTracks->where('preference_rank', 2);
                    $secondaryTrackSubmitted = $secondaryTrackPrefs->where('status', 'submitted')->isNotEmpty();

                    if ($secondaryTrack) {
                        // Secondary track exists - check if it's also submitted
                        $secondaryTrackId = $secondaryTrack->track_id;
                        $secondaryTrackModuleIds = $trackModules->get($secondaryTrackId)?->pluck('module_id') ?? collect();
                        $secondaryTrackModulePrefs = $allModules
                            ->filter(function ($m) use ($secondaryTrackId) {
                                return isset($m->track_id) && $m->track_id == $secondaryTrackId;
                            });

                        $hasSecondaryTrackModules = $secondaryTrackModulePrefs->isNotEmpty();
                        $secondaryTrackModulesStatus = null;
                        $secondaryModulesAllInCurriculum = true;

                        if ($hasSecondaryTrackModules) {
                            if ($secondaryTrackModulePrefs->where('status', 'submitted')->isNotEmpty()) {
                                $secondaryTrackModulesStatus = 'submitted';
                            } elseif ($secondaryTrackModulePrefs->where('status', 'draft')->isNotEmpty()) {
                                $secondaryTrackModulesStatus = 'draft';
                            }

                            $secSubmittedModuleIds = $secondaryTrackModulePrefs
                                ->where('status', 'submitted')
                                ->pluck('module_id');
                            if ($secSubmittedModuleIds->isNotEmpty()) {
                                $secondaryModulesAllInCurriculum = $secSubmittedModuleIds
                                    ->every(fn ($id) => $secondaryTrackModuleIds->contains($id));
                            }
                        }

                        // Secondary track must also be fully submitted with valid curriculum modules
                        $secondaryTrackFullySubmitted = ($secondaryTrackSubmitted &&
                            ($secondaryTrackModulesStatus === 'submitted' || ! $hasSecondaryTrackModules) &&
                            $secondaryModulesAllInCurriculum);

                        if ($secondaryTrackFullySubmitted) {
                            $status = 'success'; // All tracks fully submitted
                        } else {
                            $status = 'warning'; // Secondary track not fully submitted
                        }
                    } else {
                        // No secondary track, primary track submitted is enough
                        $status = 'success';
                    }
                }
                // If primary track preference is draft OR has draft modules, mark as incomplete
                elseif ($primaryTrackStatus === 'draft' || $primaryTrackModulesStatus === 'draft') {
                    $status = 'warning';
                }
                // If primary track is submitted but module prefs reference modules no longer in curriculum
                elseif ($primaryTrackStatus === 'submitted' && ! $primaryModulesAllInCurriculum) {
                    $status = 'warning';
                }
                // Otherwise remains 'destructive' (Not Started)

                // Get all core modules for primary track (they're automatically included)
                $primaryCoreModuleIds = collect();
                if ($primaryTrack) {
                    $primaryCoreModules = $trackModules->get($primaryTrack->track_id)
                        ?->where('type_name', 'CORE')
                        ->pluck('module_id') ?? collect();
                    $primaryCoreModuleIds = $primaryCoreModules;
                }

                // Get all core modules for secondary track (if exists)
                $secondaryCoreModuleIds = collect();
                if ($secondaryTrack) {
                    $secondaryCoreModules = $trackModules->get($secondaryTrack->track_id)
                        ?->where('type_name', 'CORE')
                        ->pluck('module_id') ?? collect();
                    $secondaryCoreModuleIds = $secondaryCoreModules;
                }

                // Combine all core module IDs
                $allCoreModuleIds = $primaryCoreModuleIds->merge($secondaryCoreModuleIds)->unique();

                // Get track IDs
                $primaryTrackId = $primaryTrack ? $primaryTrack->track_id : null;
                $secondaryTrackId = $secondaryTrack ? $secondaryTrack->track_id : null;

                // Separate modules by track_id from student_module_preferences
                // This ensures we know which track each module was selected for
                $primaryTrackSelectedModules = $modules->filter(function ($m) use ($primaryTrackId) {
                    return $primaryTrackId && isset($m->track_id) && $m->track_id == $primaryTrackId;
                });

                $secondaryTrackSelectedModules = $modules->filter(function ($m) use ($secondaryTrackId) {
                    return $secondaryTrackId && isset($m->track_id) && $m->track_id == $secondaryTrackId;
                });

                // For partial enrollment students (admin-assigned), only show assigned modules
                // For regular students, auto-add missing CORE and COMMON modules
                $isPartialEnrollment = $student->is_partial_enrollment ?? false;

                $coreModulesData = collect();
                $commonModulesData = collect();
                if (! $isPartialEnrollment) {
                    $existingModuleIds = $modules->pluck('module_id')->toArray();
                    if ($allCoreModuleIds->isNotEmpty()) {
                        $missingCoreIds = $allCoreModuleIds->diff($existingModuleIds);
                        if ($missingCoreIds->isNotEmpty()) {
                            $coreModulesData = DB::table('modules')
                                ->whereIn('module_id', $missingCoreIds)
                                ->select('module_id', 'module_code', 'module_name', 'credits')
                                ->get();
                        }
                    }
                    if ($commonModuleIdsForCount->isNotEmpty()) {
                        $missingCommonIds = $commonModuleIdsForCount->diff($existingModuleIds);
                        if ($missingCommonIds->isNotEmpty()) {
                            $commonModulesData = DB::table('modules')
                                ->whereIn('module_id', $missingCommonIds)
                                ->select('module_id', 'module_code', 'module_name', 'credits')
                                ->get();
                        }
                    }
                }

                // Combine: primary + secondary selected + core + common (common/empty for partial)
                $allModules = $primaryTrackSelectedModules
                    ->merge($secondaryTrackSelectedModules)
                    ->merge($coreModulesData)
                    ->merge($commonModulesData)
                    ->unique('module_id')
                    ->values();

                // Filter modules to only include those from primary track for counting
                $primaryTrackModuleIds = $primaryTrack
                    ? ($trackModules->get($primaryTrack->track_id)?->pluck('module_id') ?? collect())
                    : collect();

                // Count only primary track modules: CORE + mandatory OPTIONAL modules
                // EXCLUDE: common modules (COMMON_ALL), fallback modules (REPLACEMENT_OPTIONAL)
                $primaryTrackModulesCount = $allModules->filter(function ($m) use ($primaryCoreModuleIds, $trackModules, $primaryTrack, $primaryTrackSelectedModules, $trackSelectionRules, $isPartialEnrollment, $commonModuleIdsForCount) {
                    // 0. Common modules (COMMON_ALL) are never counted in numerics
                    if ($commonModuleIdsForCount->contains($m->module_id)) {
                        return false;
                    }
                    // 1. Core modules are always counted (full enrollment only; partial shows only what's stored)
                    if (! $isPartialEnrollment && $primaryCoreModuleIds->contains($m->module_id)) {
                        return true;
                    }

                    // 2. Must be selected for primary track
                    if (! $primaryTrack) {
                        return false;
                    }
                    $modulePref = $primaryTrackSelectedModules->firstWhere('module_id', $m->module_id);
                    if (! $modulePref) {
                        return false;
                    } // Not selected for primary track

                    // 3. Check Category field (Authority)
                    // If category is explicitly set to 'mandatory' or 'extra', verify it
                    if (isset($modulePref->category) && ! empty($modulePref->category)) {
                        return $modulePref->category === 'mandatory';
                    }

                    // 4. Fallback Logic (if category missing)

                    // Check if statically defined as fallback in track
                    $trackModuleInfo = $trackModules->get($primaryTrack->track_id)?->firstWhere('module_id', $m->module_id);
                    if ($trackModuleInfo && $trackModuleInfo->type_name === 'REPLACEMENT_OPTIONAL') {
                        return false;
                    }

                    // Check Rank Limit
                    if (isset($modulePref->preference_rank)) {
                        $selectionRule = $trackSelectionRules->get($primaryTrack->track_id);
                        $mandatoryCount = $selectionRule ? $selectionRule->min_required : 2;
                        if ($modulePref->preference_rank > $mandatoryCount) {
                            return false;
                        }
                    }

                    return true;
                })->count();

                // Process modules to add type and color info for both primary and secondary tracks
                // Use track_id from student_module_preferences to determine which track each module belongs to
                // For partial enrollment: only show modules in student_module_preferences (no auto-included core)
                $processedModules = $allModules->map(function ($m) use ($primaryTrack, $secondaryTrack, $trackModules, $primaryCoreModuleIds, $secondaryCoreModuleIds, $primaryTrackSelectedModules, $secondaryTrackSelectedModules, $trackSelectionRules, $isPartialEnrollment, $commonModuleIdsForCount) {
                    $type = 'OPTIONAL'; // Default
                    $color = null;
                    $primaryTrackType = null;
                    $secondaryTrackType = null;

                    // Ensure module_id exists
                    if (! isset($m->module_id)) {
                        return null; // Skip invalid modules
                    }

                    // Get the actual module preference object to check category
                    $primaryModulePref = $primaryTrackSelectedModules->firstWhere('module_id', $m->module_id);
                    $secondaryModulePref = $secondaryTrackSelectedModules->firstWhere('module_id', $m->module_id);

                    // Check if this module was selected for primary or secondary track (using track_id from preferences)
                    $isSelectedForPrimary = $primaryTrackSelectedModules->contains(function ($mod) use ($m) {
                        return $mod->module_id == $m->module_id;
                    });
                    $isSelectedForSecondary = $secondaryTrackSelectedModules->contains(function ($mod) use ($m) {
                        return $mod->module_id == $m->module_id;
                    });

                    // Check if this is a core or common module for primary or secondary track
                    $isPrimaryCore = $primaryCoreModuleIds->contains($m->module_id);
                    $isSecondaryCore = $secondaryCoreModuleIds->contains($m->module_id);
                    $isCommon = $commonModuleIdsForCount->contains($m->module_id);

                    // Check primary track - ONLY set primary_track_type if:
                    // 1. Core module for primary (full enrollment; auto-included), OR
                    // 2. Common module (full: auto-included; partial: from preferences), OR
                    // 3. Student SELECTED this module for primary track
                    if ($primaryTrack && ($isSelectedForPrimary || (! $isPartialEnrollment && ($isPrimaryCore || $isCommon)))) {
                        $trackModuleInfo = $trackModules->get($primaryTrack->track_id)
                            ?->firstWhere('module_id', $m->module_id);

                        // Get selection rule to check required count
                        $selectionRule = $trackSelectionRules->get($primaryTrack->track_id);
                        $mandatoryCount = $selectionRule ? $selectionRule->min_required : 2;

                        if ($trackModuleInfo) {
                            // Module exists in primary track - check type
                            $moduleTypeInTrack = $trackModuleInfo->type_name;

                            if ($moduleTypeInTrack === 'CORE') {
                                $primaryTrackType = 'CORE';
                            } elseif ($moduleTypeInTrack === 'COMMON_ALL') {
                                $primaryTrackType = 'COMMON';
                            } elseif ($moduleTypeInTrack === 'OPTIONAL' || $moduleTypeInTrack === 'REPLACEMENT_OPTIONAL') {
                                // Use the category field from student_module_preferences to determine display type
                                // 'mandatory' = preferred optional (green), 'extra' = fallback (red)
                                if ($isSelectedForPrimary && $primaryModulePref) {
                                    $category = $primaryModulePref->category ?? 'extra';
                                    $primaryTrackType = ($category === 'mandatory') ? 'OPTIONAL' : 'REPLACEMENT_OPTIONAL';
                                } else {
                                    $primaryTrackType = $moduleTypeInTrack;
                                }
                            } else {
                                $primaryTrackType = $moduleTypeInTrack;
                            }
                        } elseif ($isPrimaryCore) {
                            $primaryTrackType = 'CORE';
                        } elseif ($isCommon) {
                            $primaryTrackType = 'COMMON';
                        }

                        // Set type and color if module is selected for primary track or is a primary core/common module
                        // Fallback modules (REPLACEMENT_OPTIONAL) should be red and not counted
                        if ($primaryTrackType === 'CORE' || $isPrimaryCore) {
                            $type = 'CORE';
                            $color = '#3b82f6'; // Blue color for core modules
                        } elseif ($primaryTrackType === 'COMMON' || $isCommon) {
                            $type = 'COMMON';
                            $color = '#8b5cf6'; // Purple for common modules
                        } elseif ($primaryTrackType === 'REPLACEMENT_OPTIONAL') {
                            $type = 'REPLACEMENT_OPTIONAL';
                            $color = '#ef4444'; // Red color for fallback modules
                        } elseif ($primaryTrackType === 'OPTIONAL') {
                            $type = 'OPTIONAL';
                            $color = '#22c55e'; // Green color for optional modules
                        }
                    }

                    // Check secondary track - set secondary_track_type if:
                    // 1. Common module (common to all tracks - show in both tabs), OR
                    // 2. Core module for secondary track (auto-included), OR
                    // 3. Student SELECTED this module for secondary track
                    if ($isCommon && $secondaryTrack) {
                        $secondaryTrackType = 'COMMON';
                    }
                    if ($secondaryTrack && ($isSelectedForSecondary || (! $isPartialEnrollment && $isSecondaryCore))) {
                        $trackModuleInfo = $trackModules->get($secondaryTrack->track_id)
                            ?->firstWhere('module_id', $m->module_id);

                        // Get selection rule to check required count for secondary track
                        $selectionRule = $trackSelectionRules->get($secondaryTrack->track_id);
                        $mandatoryCount = $selectionRule ? $selectionRule->min_required : 2;

                        if ($trackModuleInfo) {
                            // Module exists in secondary track - check type
                            $moduleTypeInTrack = $trackModuleInfo->type_name;

                            if ($moduleTypeInTrack === 'CORE') {
                                $secondaryTrackType = 'CORE';
                            } elseif ($moduleTypeInTrack === 'OPTIONAL' || $moduleTypeInTrack === 'REPLACEMENT_OPTIONAL') {
                                // Use the category field from student_module_preferences to determine display type
                                // 'mandatory' = preferred optional (green), 'extra' = fallback (red)
                                if ($isSelectedForSecondary && $secondaryModulePref) {
                                    $category = $secondaryModulePref->category ?? 'extra';
                                    $secondaryTrackType = ($category === 'mandatory') ? 'OPTIONAL' : 'REPLACEMENT_OPTIONAL';
                                } else {
                                    $secondaryTrackType = $moduleTypeInTrack;
                                }
                            } else {
                                $secondaryTrackType = $moduleTypeInTrack;
                            }
                        } elseif ($isSecondaryCore) {
                            // It's a core module for secondary track
                            $secondaryTrackType = 'CORE';
                        }

                        // Apply colors for secondary track modules if:
                        // 1. Module is selected for secondary track, OR
                        // 2. Module is a core module for secondary track
                        // Only override if not already set by primary track selection
                        if (! $isSelectedForPrimary && ! $isPrimaryCore) {
                            if ($secondaryTrackType === 'CORE' || $isSecondaryCore) {
                                $type = 'CORE';
                                $color = '#3b82f6'; // Blue color for core modules
                            } elseif ($secondaryTrackType === 'REPLACEMENT_OPTIONAL') {
                                $type = 'REPLACEMENT_OPTIONAL';
                                $color = '#ef4444'; // Red color for fallback modules
                            } elseif ($secondaryTrackType === 'OPTIONAL') {
                                $type = 'OPTIONAL';
                                $color = '#22c55e'; // Green color for optional modules
                            }
                        }
                    }

                    // Ensure all required fields exist
                    if (! isset($m->module_id)) {
                        return null; // Skip invalid modules
                    }

                    return [
                        'id' => $m->module_id,
                        'code' => $m->module_code ?? '',
                        'name' => $m->module_name ?? '',
                        'credits' => $m->credits ?? 0,
                        'type' => $type,
                        'color' => $color,
                        'primary_track_type' => $primaryTrackType,
                        'secondary_track_type' => $secondaryTrackType,
                        'status' => $m->status ?? 'submitted',
                    ];
                })->filter(); // Remove any null entries

                $formOpenUntil = $student->form_open_until ?? null;
                $formClosedUntil = $student->form_closed_until ?? null;
                $hasFormOverride = $formOpenUntil && \Carbon\Carbon::parse($formOpenUntil)->isFuture();
                $hasFormClosedOverride = $formClosedUntil && \Carbon\Carbon::parse($formClosedUntil)->isFuture();

                return [
                    'id' => $student->user_id,
                    'registration_number' => $student->registration_number,
                    'name' => $student->first_name.' '.$student->last_name,
                    'email' => $student->email,
                    'academic_year' => $currentYear->year_label,
                    'is_active' => (bool) $student->is_active,
                    'has_form_override' => $hasFormOverride,
                    'has_form_closed_override' => $hasFormClosedOverride,
                    'inactive_reason' => $student->inactive_reason,
                    'inactive_at' => $student->inactive_at,
                    'modulesSelected' => $primaryTrackModulesCount,
                    'track' => $primaryTrack ? $primaryTrack->track_name : 'N/A',
                    'track_color' => $primaryTrack ? $primaryTrack->color_hex : null,
                    'secondary_track' => $secondaryTrack ? [
                        'id' => $secondaryTrack->track_id,
                        'name' => $secondaryTrack->track_name,
                        'color' => $secondaryTrack->color_hex,
                    ] : null,
                    'status' => $status,
                    'details' => [
                        'modules' => $processedModules,
                        'primary_track_id' => $primaryTrack ? $primaryTrack->track_id : null,
                        'secondary_track_id' => $secondaryTrack ? $secondaryTrack->track_id : null,
                        'joined_at' => $student->enrollment_completed_at,
                        'inactive_reason' => $student->inactive_reason,
                        'inactive_at' => $student->inactive_at,
                        'archived_at' => $student->archived_at,
                        'tracks' => $tracks->map(function ($t) {
                            return [
                                'id' => $t->track_id,
                                'name' => $t->track_name,
                                'priority' => $t->preference_rank === 1 ? 'Primary' : 'Secondary',
                                'status' => $t->status ?? 'submitted',
                            ];
                        }),
                    ],
                ];
            });

            // Apply status filter (after status is determined)
            if ($statusFilter) {
                $data = $data->filter(function ($student) use ($statusFilter) {
                    return $student['status'] === $statusFilter;
                })->values();
            }

            // Apply track filter (after track is determined)
            if ($trackFilter) {
                $data = $data->filter(function ($student) use ($trackFilter) {
                    return isset($student['details']['primary_track_id']) &&
                           $student['details']['primary_track_id'] == $trackFilter;
                })->values();
            }

            // Apply sorting by status or track if needed (after data is transformed)
            if ($sortBy === 'status' || $sortBy === 'track') {
                $data = $data->sortBy(function ($student) use ($sortBy) {
                    if ($sortBy === 'status') {
                        $statusOrder = ['success' => 1, 'warning' => 2, 'destructive' => 3];

                        return $statusOrder[$student['status']] ?? 4;
                    } else { // track
                        return $student['track'] ?? 'ZZZ';
                    }
                }, SORT_REGULAR, $sortOrder === 'desc');
                $data = $data->values();
            }

            // Calculate total after filtering (before pagination)
            $filteredTotal = $data->count();
            $lastPage = max(1, (int) ceil($filteredTotal / $perPage));

            // Apply pagination AFTER filtering
            $offset = ($page - 1) * $perPage;
            $paginatedData = $data->slice($offset, $perPage)->values();

            // Calculate correct 'from' and 'to' values based on filtered and paginated data
            $from = $filteredTotal > 0 ? $offset + 1 : 0;
            $to = min($offset + $perPage, $filteredTotal);

            return response()->json([
                'data' => $paginatedData->toArray(),
                'meta' => [
                    'current_page' => $page,
                    'per_page' => $perPage,
                    'total' => $filteredTotal,
                    'last_page' => $lastPage,
                    'from' => $from,
                    'to' => $to,
                ],
            ]);

        } catch (\Exception $e) {
            Log::error('Error fetching students: '.$e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);

            return response()->json([
                'message' => config('app.debug') ? 'Error fetching students: '.$e->getMessage() : 'Error fetching students.',
                'data' => [],
                'meta' => [
                    'current_page' => 1,
                    'per_page' => 50,
                    'total' => 0,
                    'last_page' => 1,
                ],
            ], 500);
        }
    }

    /**
     * Get activity logs for a student
     */
    public function getActivityLogs(Request $request, $userId): JsonResponse
    {
        // Optional: Check for admin if authenticated, but allow unauthenticated requests
        // (matching pattern of other admin routes)
        // Use new universal ActivityLog system
        $logs = ActivityLog::where('loggable_type', 'student')
            ->where('loggable_id', $userId)
            ->with('performer:user_id,first_name,last_name,email')
            ->orderBy('created_at', 'desc')
            ->limit(100)
            ->get();

        return response()->json(['data' => $logs]);
    }

    /**
     * Reset a student's submission.
     *
     * Accepts an optional `mode` query/body parameter:
     *   - "delete" (default): hard-deletes all preference rows and clears enrollment flags.
     *   - "draft":  reverts all preferences to draft status, preserving the rows, and clears enrollment_completed_at.
     */
    public function destroy(Request $request, $userId): JsonResponse
    {
        // Get requested academic year or default to current
        $yearId = $request->input('year_id');
        if (! $yearId) {
            $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        }

        if (! $yearId) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $mode = $request->input('mode', 'delete'); // 'delete' | 'draft'
        if (! in_array($mode, ['delete', 'draft'])) {
            return response()->json(['message' => 'Invalid mode. Use "delete" or "draft".'], 422);
        }

        $user = $request->user();
        $notifyStudent = $request->boolean('notify_student', false);

        // Get student info before reset (for email notification)
        $student = DB::table('users')->where('user_id', $userId)->first();

        DB::transaction(function () use ($userId, $yearId, $user, $mode) {
            if ($mode === 'draft') {
                // Revert to draft — preserve preference rows, just unlock them
                DB::table('student_track_preferences')
                    ->where('user_id', $userId)
                    ->where('year_id', $yearId)
                    ->update(['status' => 'draft']);

                DB::table('student_module_preferences')
                    ->where('user_id', $userId)
                    ->where('year_id', $yearId)
                    ->update(['status' => 'draft']);

                // Clear enrollment timestamp only
                DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->where('year_id', $yearId)
                    ->update(['enrollment_completed_at' => null]);

                $performedBy = $user ? $user->user_id : null;
                ActivityLog::log('student', $userId, 'reset', 'Student submission reverted to draft - preferences preserved', ['year_id' => $yearId, 'mode' => 'draft'], $performedBy);
            } else {
                // Hard delete — remove all preference rows and clear all enrollment flags
                DB::table('student_track_preferences')
                    ->where('user_id', $userId)
                    ->where('year_id', $yearId)
                    ->delete();

                DB::table('student_module_preferences')
                    ->where('user_id', $userId)
                    ->where('year_id', $yearId)
                    ->delete();

                // Reset enrollment status and clear partial enrollment flags
                DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->where('year_id', $yearId)
                    ->update([
                        'enrollment_completed_at' => null,
                        'is_partial_enrollment' => false,
                        'admin_notes' => null,
                    ]);

                $performedBy = $user ? $user->user_id : null;
                ActivityLog::log('student', $userId, 'reset', 'Student submission reset - all preferences deleted', ['year_id' => $yearId, 'mode' => 'delete'], $performedBy);
            }
        });

        // Send notification email if requested
        $emailSent = false;
        if ($notifyStudent && $student) {
            $template = EmailTemplate::getByKey('submission_reset');
            if ($template && $template->is_active) {
                try {
                    $data = [
                        'student_name' => $student->first_name.' '.$student->last_name,
                        'student_email' => $student->email,
                    ];
                    $rendered = $template->render($data);

                    Mail::to($student->email)->send(new GenericTemplateMail(
                        $rendered['subject'],
                        $rendered['body'],
                        $student->first_name.' '.$student->last_name,
                        $student->email,
                        'submission_reset'
                    ));
                    $emailSent = true;
                } catch (\Exception $e) {
                    Log::error('Failed to send reset email to '.$student->email.': '.$e->getMessage());
                }
            }
        }

        $modeLabel = $mode === 'draft' ? 'reverted to draft' : 'deleted';

        return response()->json([
            'message' => "Student submission {$modeLabel} successfully",
            'mode' => $mode,
            'email_sent' => $emailSent,
        ]);
    }

    /**
     * Toggle student active status
     */
    public function toggleActive(Request $request, $userId): JsonResponse
    {
        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $targetYearId = $currentYearId;

        // Try to find student in current year first
        $student = null;
        if ($currentYearId) {
            $student = DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $currentYearId)
                ->first();
        }

        // If not found in current year, search for the student in any year
        // This handles cases where we're managing a student from a different academic year
        if (! $student) {
            $student = DB::table('intake_students')
                ->where('user_id', $userId)
                ->orderByRaw('archived_at IS NULL DESC') // Prioritize non-archived records
                ->orderBy('year_id', 'desc') // Then most recent year
                ->first();

            if ($student) {
                $targetYearId = $student->year_id;
            }
        }

        if (! $student) {
            return response()->json(['message' => 'Student not found in any intake'], 404);
        }

        $newStatus = ! $student->is_active;
        $reason = $request->input('reason');

        $user = $request->user();

        DB::transaction(function () use ($userId, $targetYearId, $newStatus, $reason, $user) {
            // Update active status
            DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $targetYearId)
                ->update([
                    'is_active' => $newStatus,
                    // When deactivating, capture reason and timestamp. When activating, clear them.
                    'inactive_reason' => $newStatus ? null : ($reason ?: null),
                    'inactive_at' => $newStatus ? null : now(),
                ]);

            // If deactivating, revert submissions to draft and reset enrollment status
            if (! $newStatus) {
                // Revert track selections to draft (scoped to target year)
                DB::table('student_track_preferences')
                    ->where('user_id', $userId)
                    ->where('year_id', $targetYearId)
                    ->update(['status' => 'draft']);

                // Revert module selections to draft (scoped to target year)
                DB::table('student_module_preferences')
                    ->where('user_id', $userId)
                    ->where('year_id', $targetYearId)
                    ->update(['status' => 'draft']);

                // Reset enrollment status
                DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->where('year_id', $targetYearId)
                    ->update(['enrollment_completed_at' => null]);
            }

            // Log activity (allow null performed_by for unauthenticated requests)
            $performedBy = $user ? $user->user_id : null;
            $action = $newStatus ? 'activated' : 'deactivated';
            $description = $newStatus
                ? 'Student activated'
                : ('Student deactivated'.($reason ? ': '.$reason : ''));

            ActivityLog::log('student', $userId, $action, $description, [
                'year_id' => $targetYearId,
                'reason' => $reason,
            ], $performedBy);
        });

        return response()->json([
            'message' => $newStatus ? 'Student activated' : 'Student deactivated and submissions reverted to draft',
            'is_active' => $newStatus,
        ]);
    }

    /**
     * Bulk actions on students
     */
    public function bulkAction(Request $request): JsonResponse
    {
        $validator = \Illuminate\Support\Facades\Validator::make($request->all(), [
            'action' => 'required|in:activate,deactivate,reset,archive',
            'user_ids' => 'required|array',
            'user_ids.*' => 'required|string',
            'reason' => 'nullable|string|max:500',
            'mode' => 'nullable|in:delete,draft', // Only used when action=reset
        ]);

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        $action = $request->input('action');
        $userIds = $request->input('user_ids');
        $reason = $request->input('reason');
        $resetMode = $request->input('mode', 'delete'); // 'delete' | 'draft' — only relevant for action=reset

        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        if (! $yearId) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $successCount = 0;
        $errors = [];

        DB::transaction(function () use ($action, $userIds, $reason, $yearId, $resetMode, &$successCount, &$errors) {
            foreach ($userIds as $userId) {
                try {
                    switch ($action) {
                        case 'activate':
                            DB::table('intake_students')
                                ->where('user_id', $userId)
                                ->where('year_id', $yearId)
                                ->update([
                                    'is_active' => true,
                                    'inactive_reason' => null,
                                    'inactive_at' => null,
                                ]);
                            $successCount++;
                            break;

                        case 'deactivate':
                            DB::table('intake_students')
                                ->where('user_id', $userId)
                                ->where('year_id', $yearId)
                                ->update([
                                    'is_active' => false,
                                    'inactive_reason' => $reason,
                                    'inactive_at' => now(),
                                ]);

                            // Revert submissions to draft (match toggleActive behavior)
                            DB::table('student_track_preferences')
                                ->where('user_id', $userId)
                                ->where('year_id', $yearId)
                                ->update(['status' => 'draft']);

                            DB::table('student_module_preferences')
                                ->where('user_id', $userId)
                                ->where('year_id', $yearId)
                                ->update(['status' => 'draft']);

                            DB::table('intake_students')
                                ->where('user_id', $userId)
                                ->where('year_id', $yearId)
                                ->update(['enrollment_completed_at' => null]);

                            $successCount++;
                            break;

                        case 'reset':
                            if ($resetMode === 'draft') {
                                DB::table('student_track_preferences')
                                    ->where('user_id', $userId)
                                    ->where('year_id', $yearId)
                                    ->update(['status' => 'draft']);
                                DB::table('student_module_preferences')
                                    ->where('user_id', $userId)
                                    ->where('year_id', $yearId)
                                    ->update(['status' => 'draft']);
                                DB::table('intake_students')
                                    ->where('user_id', $userId)
                                    ->where('year_id', $yearId)
                                    ->update(['enrollment_completed_at' => null]);
                            } else {
                                DB::table('student_track_preferences')->where('user_id', $userId)->where('year_id', $yearId)->delete();
                                DB::table('student_module_preferences')->where('user_id', $userId)->where('year_id', $yearId)->delete();
                                DB::table('intake_students')
                                    ->where('user_id', $userId)
                                    ->where('year_id', $yearId)
                                    ->update([
                                        'enrollment_completed_at' => null,
                                        'is_partial_enrollment' => false,
                                        'admin_notes' => null,
                                    ]);
                            }
                            $successCount++;
                            break;

                        case 'archive':
                            DB::table('intake_students')
                                ->where('user_id', $userId)
                                ->where('year_id', $yearId)
                                ->update([
                                    'is_active' => false,
                                    'archived_at' => now(),
                                ]);
                            $successCount++;
                            break;
                    }
                } catch (\Exception $e) {
                    $errors[] = "Failed to {$action} student {$userId}: ".$e->getMessage();
                }
            }
        });

        return response()->json([
            'message' => 'Bulk action completed',
            'success_count' => $successCount,
            'error_count' => count($errors),
            'errors' => $errors,
        ]);
    }

    /**
     * Open the enrollment form for a single student.
     * - When form globally open: clears form_closed_until (restore access).
     * - When form globally closed: sets form_open_until (per-student open override).
     */
    public function openForm(Request $request, string $userId): JsonResponse
    {
        $validated = $request->validate([
            'until' => 'nullable|date',
        ]);

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        if (! $currentYear) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $intake = DB::table('intake_students')
            ->where('user_id', $userId)
            ->where('year_id', $currentYear->year_id)
            ->first();

        if (! $intake) {
            return response()->json(['message' => 'Student not found in current year intake'], 404);
        }

        $isGloballyOpen = (bool) $currentYear->selection_open;

        if ($isGloballyOpen) {
            $updated = DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->whereNotNull('form_closed_until')
                ->update(['form_closed_until' => null]);
            if (! $updated) {
                return response()->json(['message' => 'Student already has form access (no close override to revoke)'], 404);
            }
            ActivityLog::log('student', $userId, 'form_opened', 'Per-student form close override revoked', ['form_closed_until' => null], $request->user()->user_id);

            return response()->json([
                'success' => true,
                'message' => 'Form opened for student (close override revoked).',
            ]);
        }

        $until = isset($validated['until'])
            ? Carbon::parse($validated['until'])
            : now()->addDays(7);

        DB::table('intake_students')
            ->where('user_id', $userId)
            ->where('year_id', $currentYear->year_id)
            ->update(['form_open_until' => $until]);

        ActivityLog::log('student', $userId, 'form_opened',
            "Form opened for student until {$until->toDateTimeString()}",
            ['form_open_until' => $until->toDateTimeString()], $request->user()->user_id);

        return response()->json([
            'success' => true,
            'message' => 'Form opened for student until '.$until->format('d M Y, H:i'),
        ]);
    }

    /**
     * Open the enrollment form for multiple students (bulk).
     * - When form globally open: clears form_closed_until for each.
     * - When form globally closed: sets form_open_until for each.
     */
    public function openFormBulk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'user_ids' => 'required|array',
            'user_ids.*' => 'required|string',
            'until' => 'nullable|date|after:now',
        ]);

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        if (! $currentYear) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $isGloballyOpen = (bool) $currentYear->selection_open;
        $userIds = $validated['user_ids'];
        $openedCount = 0;
        $until = $isGloballyOpen ? null : (
            isset($validated['until'])
                ? \Carbon\Carbon::parse($validated['until'])
                : now()->addDays(7)
        );

        foreach ($userIds as $uid) {
            if ($isGloballyOpen) {
                $updated = DB::table('intake_students')
                    ->where('user_id', $uid)
                    ->where('year_id', $currentYear->year_id)
                    ->whereNotNull('form_closed_until')
                    ->update(['form_closed_until' => null]);
            } else {
                $updated = DB::table('intake_students')
                    ->where('user_id', $uid)
                    ->where('year_id', $currentYear->year_id)
                    ->update(['form_open_until' => $until]);
            }
            if ($updated) {
                $openedCount++;
                ActivityLog::log('student', $uid, 'form_opened',
                    $isGloballyOpen ? 'Per-student form close override revoked' : "Form opened until {$until->toDateTimeString()}",
                    $isGloballyOpen ? ['form_closed_until' => null] : ['form_open_until' => $until->toDateTimeString()],
                    $request->user()->user_id);
            }
        }

        $message = $isGloballyOpen
            ? "Form opened for {$openedCount} student(s) (close override revoked)."
            : "Form opened for {$openedCount} student(s) until ".$until->format('d M Y, H:i');

        return response()->json([
            'success' => true,
            'opened_count' => $openedCount,
            'message' => $message,
        ]);
    }

    /**
     * Close the enrollment form for a single student.
     * - When form globally open: sets form_closed_until (revoke access for this student).
     * - When form globally closed: clears form_open_until (revoke per-student open override).
     */
    public function closeForm(Request $request, string $userId): JsonResponse
    {
        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        if (! $currentYear) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $intake = DB::table('intake_students')
            ->where('user_id', $userId)
            ->where('year_id', $currentYear->year_id)
            ->first();

        if (! $intake) {
            return response()->json(['message' => 'Student not found in current year intake'], 404);
        }

        $isGloballyOpen = (bool) $currentYear->selection_open;

        if ($isGloballyOpen) {
            $until = now()->addDays(7);
            DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->update(['form_closed_until' => $until]);
            ActivityLog::log('student', $userId, 'form_closed',
                "Form closed for student until {$until->toDateTimeString()}", ['form_closed_until' => $until->toDateTimeString()], $request->user()->user_id);

            return response()->json([
                'success' => true,
                'message' => 'Form closed for student until '.$until->format('d M Y, H:i'),
            ]);
        }

        $updated = DB::table('intake_students')
            ->where('user_id', $userId)
            ->where('year_id', $currentYear->year_id)
            ->whereNotNull('form_open_until')
            ->update(['form_open_until' => null]);

        if (! $updated) {
            return response()->json(['message' => 'Student has no per-student form override to revoke'], 404);
        }

        ActivityLog::log('student', $userId, 'form_closed',
            'Per-student form override revoked', ['form_open_until' => null], $request->user()->user_id);

        return response()->json([
            'success' => true,
            'message' => 'Form closed for student (override revoked).',
        ]);
    }

    /**
     * Close the enrollment form for multiple students.
     * - When form globally open: sets form_closed_until for each.
     * - When form globally closed: clears form_open_until for those who have it.
     */
    public function closeFormBulk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'user_ids' => 'required|array',
            'user_ids.*' => 'required|string',
        ]);

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        if (! $currentYear) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $isGloballyOpen = (bool) $currentYear->selection_open;
        $userIds = $validated['user_ids'];
        $closedCount = 0;
        $until = $isGloballyOpen ? now()->addDays(7) : null;

        foreach ($userIds as $uid) {
            if ($isGloballyOpen) {
                $updated = DB::table('intake_students')
                    ->where('user_id', $uid)
                    ->where('year_id', $currentYear->year_id)
                    ->update(['form_closed_until' => $until]);
            } else {
                $updated = DB::table('intake_students')
                    ->where('user_id', $uid)
                    ->where('year_id', $currentYear->year_id)
                    ->whereNotNull('form_open_until')
                    ->update(['form_open_until' => null]);
            }
            if ($updated) {
                $closedCount++;
                ActivityLog::log('student', $uid, 'form_closed',
                    $isGloballyOpen ? "Form closed until {$until->toDateTimeString()}" : 'Per-student form override revoked',
                    $isGloballyOpen ? ['form_closed_until' => $until->toDateTimeString()] : ['form_open_until' => null],
                    $request->user()->user_id);
            }
        }

        $message = $isGloballyOpen
            ? "Form closed for {$closedCount} student(s) until ".$until->format('d M Y, H:i')
            : "Form closed for {$closedCount} student(s) (override revoked).";

        return response()->json([
            'success' => true,
            'closed_count' => $closedCount,
            'message' => $message,
        ]);
    }

    /**
     * Reset submissions for students (bulk reset).
     * Scope options:
     * - 'all': Reset all submitted students
     * - 'track': Reset only students who selected a specific track
     */
    public function resetSubmissions(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'scope' => 'required|in:all,track',
            'track_id' => 'required_if:scope,track|nullable|integer',
            'notify_students' => 'boolean',
            'mode' => 'nullable|in:delete,draft', // 'draft' (default) | 'delete'
        ]);

        $scope = $validated['scope'];
        $trackId = $validated['track_id'] ?? null;
        $notifyStudents = $validated['notify_students'] ?? false;
        $mode = $validated['mode'] ?? 'draft'; // bulk reset defaults to draft

        // Get current academic year
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        if (! $yearId) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $user = $request->user();
        $affectedCount = 0;
        $trackName = null;
        $userIds = [];

        if ($scope === 'track' && $trackId) {
            $trackName = DB::table('tracks')->where('track_id', $trackId)->value('track_name');
        }

        DB::beginTransaction();
        try {
            // Build query based on scope
            if ($scope === 'all') {
                // Get all user IDs with submitted track preferences for current year
                $userIds = DB::table('student_track_preferences')
                    ->where('year_id', $yearId)
                    ->where('status', 'submitted')
                    ->pluck('user_id')
                    ->unique()
                    ->values()
                    ->toArray();
            } else {
                // Get user IDs who selected this specific track (as primary) for current year
                $userIds = DB::table('student_track_preferences')
                    ->where('year_id', $yearId)
                    ->where('track_id', $trackId)
                    ->where('preference_rank', 1) // Primary track
                    ->where('status', 'submitted')
                    ->pluck('user_id')
                    ->unique()
                    ->values()
                    ->toArray();
            }

            $affectedCount = count($userIds);

            if ($affectedCount > 0) {
                if ($mode === 'delete') {
                    // Hard delete all preference rows
                    DB::table('student_track_preferences')
                        ->whereIn('user_id', $userIds)
                        ->where('year_id', $yearId)
                        ->delete();

                    DB::table('student_module_preferences')
                        ->whereIn('user_id', $userIds)
                        ->where('year_id', $yearId)
                        ->delete();

                    DB::table('intake_students')
                        ->whereIn('user_id', $userIds)
                        ->where('year_id', $yearId)
                        ->update([
                            'enrollment_completed_at' => null,
                            'is_partial_enrollment' => false,
                            'admin_notes' => null,
                        ]);
                } else {
                    // Revert track preferences to draft (scoped to current year)
                    DB::table('student_track_preferences')
                        ->whereIn('user_id', $userIds)
                        ->where('year_id', $yearId)
                        ->where('status', 'submitted')
                        ->update(['status' => 'draft']);

                    // Revert module preferences to draft (scoped to current year)
                    DB::table('student_module_preferences')
                        ->whereIn('user_id', $userIds)
                        ->where('year_id', $yearId)
                        ->where('status', 'submitted')
                        ->update(['status' => 'draft']);

                    // Clear enrollment_completed_at
                    DB::table('intake_students')
                        ->whereIn('user_id', $userIds)
                        ->where('year_id', $yearId)
                        ->update(['enrollment_completed_at' => null]);
                }
            }

            DB::commit();

            // Log activity
            $modeLabel = $mode === 'delete' ? 'deleted' : 'reverted to draft';
            $description = $scope === 'all'
                ? "Bulk reset: {$affectedCount} student submissions {$modeLabel}"
                : "Bulk reset for track '{$trackName}': {$affectedCount} student submissions {$modeLabel}";

            ActivityLog::log(
                'enrollment_form',
                '',
                'bulk_reset_submissions',
                $description,
                [
                    'scope' => $scope,
                    'track_id' => $trackId,
                    'track_name' => $trackName,
                    'affected_count' => $affectedCount,
                    'mode' => $mode,
                ],
                $user ? $user->user_id : null
            );

        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Error resetting submissions: '.$e->getMessage());

            return response()->json([
                'success' => false,
                'message' => config('app.debug') ? 'Failed to reset submissions: '.$e->getMessage() : 'Failed to reset submissions.',
            ], 500);
        }

        // Send notification emails if requested (after transaction committed)
        $emailsSent = 0;
        if ($notifyStudents && count($userIds) > 0) {
            $template = EmailTemplate::getByKey('submission_reset');
            if ($template && $template->is_active) {
                // Get student details for affected users
                $students = DB::table('users')
                    ->whereIn('user_id', $userIds)
                    ->select('user_id', 'email', 'first_name', 'last_name')
                    ->get();

                foreach ($students as $student) {
                    try {
                        $data = [
                            'student_name' => $student->first_name.' '.$student->last_name,
                            'student_email' => $student->email,
                        ];
                        $rendered = $template->render($data);

                        Mail::to($student->email)->send(new GenericTemplateMail(
                            $rendered['subject'],
                            $rendered['body'],
                            $student->first_name.' '.$student->last_name,
                            $student->email,
                            'submission_reset'
                        ));
                        $emailsSent++;
                    } catch (\Exception $e) {
                        Log::error('Failed to send bulk reset email to '.$student->email.': '.$e->getMessage());
                    }
                }
            }
        }

        return response()->json([
            'success' => true,
            'message' => $description,
            'affected_count' => $affectedCount,
            'emails_sent' => $emailsSent,
        ]);
    }

    /**
     * Check compatibility of a student's previous selections against the current year's curriculum.
     * Works for both archived students (shows previous selections) and active students (just returns available tracks).
     */
    public function checkCompatibility($userId): JsonResponse
    {
        $currentYear = DB::table('academic_years')->where('is_current', true)->first();

        if (! $currentYear) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        // First, check if user exists
        $user = DB::table('users')->where('user_id', $userId)->first();

        if (! $user) {
            return response()->json(['message' => 'Student not found'], 404);
        }

        // Try to get archived student info (from a previous year)
        // Prioritize records with archived_at set, then any non-current year record
        $archivedIntake = DB::table('intake_students as i')
            ->join('academic_years as y', 'i.year_id', '=', 'y.year_id')
            ->where('i.user_id', $userId)
            ->where('i.year_id', '!=', $currentYear->year_id)
            ->whereNotNull('i.archived_at')
            ->orderByDesc('i.archived_at')  // Most recently archived first
            ->orderByDesc('y.start_date')
            ->select('i.year_id', 'y.year_label', 'i.archived_at', 'i.is_partial_enrollment')
            ->first();

        $isArchived = (bool) $archivedIntake;
        $studentYearId = null;
        $studentYearLabel = null;
        $archivedAt = null;

        if ($archivedIntake) {
            // Use archived year info
            $studentYearId = $archivedIntake->year_id;
            $studentYearLabel = $archivedIntake->year_label;
            $archivedAt = $archivedIntake->archived_at;
        } else {
            // Try to get active student in current year
            $currentIntake = DB::table('intake_students as i')
                ->join('academic_years as y', 'i.year_id', '=', 'y.year_id')
                ->where('i.user_id', $userId)
                ->where('i.year_id', $currentYear->year_id)
                ->select('i.year_id', 'y.year_label', 'i.archived_at')
                ->first();

            if ($currentIntake) {
                $studentYearId = $currentIntake->year_id;
                $studentYearLabel = $currentIntake->year_label;
                $archivedAt = $currentIntake->archived_at;
            } else {
                // Student exists but has no intake record - use current year as default
                $studentYearId = $currentYear->year_id;
                $studentYearLabel = $currentYear->year_label;
                $archivedAt = null;
            }
        }

        // Build student object from user + intake info
        $student = (object) [
            'user_id' => $user->user_id,
            'first_name' => $user->first_name,
            'last_name' => $user->last_name,
            'email' => $user->email,
            'year_id' => $studentYearId,
            'year_label' => $studentYearLabel,
            'archived_at' => $archivedAt,
        ];

        // Get previous track preferences
        $trackPrefs = DB::table('student_track_preferences as stp')
            ->join('tracks as t', 'stp.track_id', '=', 't.track_id')
            ->where('stp.user_id', $userId)
            ->where('stp.year_id', $student->year_id)
            ->select('t.track_id', 't.track_name', 't.track_code', 't.is_active', 't.color_hex', 'stp.preference_rank')
            ->get();

        // Check track availability in current year curriculum
        $tracksCompatibility = $trackPrefs->map(function ($track) use ($currentYear) {
            $existsInCurrent = DB::table('track_modules')
                ->where('track_id', $track->track_id)
                ->where('year_id', $currentYear->year_id)
                ->exists();

            return [
                'track_id' => $track->track_id,
                'track_name' => $track->track_name,
                'track_code' => $track->track_code,
                'color_hex' => $track->color_hex,
                'preference_rank' => $track->preference_rank,
                'available' => $track->is_active && $existsInCurrent,
                'reason' => ! $track->is_active ? 'Track discontinued' : (! $existsInCurrent ? 'No curriculum for current year' : null),
            ];
        });

        // Get previous module preferences (student selected optional modules)
        $modulePrefs = DB::table('student_module_preferences as smp')
            ->join('modules as m', 'smp.module_id', '=', 'm.module_id')
            ->where('smp.user_id', $userId)
            ->where('smp.year_id', $student->year_id)
            ->select('m.module_id', 'm.module_code', 'm.module_name', 'm.credits', 'm.is_active', 'smp.track_id', 'smp.category')
            ->get();

        // Also get CORE modules from the student's selected tracks
        $trackIds = $trackPrefs->pluck('track_id')->toArray();
        $coreModules = DB::table('track_modules as tm')
            ->join('modules as m', 'tm.module_id', '=', 'm.module_id')
            ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
            ->where('tm.year_id', $student->year_id)
            ->whereIn('tm.track_id', $trackIds)
            ->where('mt.type_name', 'CORE')
            ->select('m.module_id', 'm.module_code', 'm.module_name', 'm.credits', 'm.is_active', 'tm.track_id', DB::raw("'core' as category"))
            ->get();

        // Combine optional preferences with core modules
        $allModules = $modulePrefs->concat($coreModules);

        // Check module availability in current year curriculum
        // Must check per-track: a module removed from Track A but still in Track B
        // should show as unavailable for a student who selected it under Track A.
        $modulesCompatibility = $allModules->map(function ($module) use ($currentYear) {
            // Check if module still exists in the SAME TRACK in the current year's curriculum
            $inSameTrack = $module->track_id ? DB::table('track_modules')
                ->where('module_id', $module->module_id)
                ->where('track_id', $module->track_id)
                ->where('year_id', $currentYear->year_id)
                ->exists() : false;

            // Also check if it exists in ANY track (for informational purposes)
            $inAnyCurriculum = DB::table('track_modules')
                ->where('module_id', $module->module_id)
                ->where('year_id', $currentYear->year_id)
                ->exists();

            $available = $module->is_active && $inSameTrack;

            // Build reason with context about where the module went
            $reason = null;
            if (! $module->is_active) {
                $reason = 'Module discontinued';
            } elseif (! $inSameTrack && $inAnyCurriculum) {
                $reason = 'Removed from this track (still in other tracks)';
            } elseif (! $inSameTrack) {
                $reason = 'Not in current curriculum';
            }

            return [
                'module_id' => $module->module_id,
                'module_code' => $module->module_code,
                'module_name' => $module->module_name,
                'credits' => $module->credits,
                'category' => $module->category,
                'track_id' => $module->track_id,
                'available' => $available,
                'reason' => $reason,
            ];
        });

        // Get COMMON_ALL modules from student's previous year and check compatibility
        $commonTypeId = \App\Models\ModuleType::where('type_name', \App\Models\ModuleType::COMMON_ALL)->value('type_id');
        $commonModulesCompatibility = collect();
        if ($commonTypeId) {
            $commonModulesFromYear = DB::table('track_modules as tm')
                ->join('modules as m', 'tm.module_id', '=', 'm.module_id')
                ->where('tm.year_id', $student->year_id)
                ->where('tm.module_type_id', $commonTypeId)
                ->select('m.module_id', 'm.module_code', 'm.module_name', 'm.credits', 'm.is_active')
                ->distinct()
                ->get();

            $commonModulesCompatibility = $commonModulesFromYear->map(function ($module) use ($currentYear) {
                $inCurriculum = DB::table('track_modules')
                    ->where('module_id', $module->module_id)
                    ->where('year_id', $currentYear->year_id)
                    ->exists();

                return [
                    'module_id' => $module->module_id,
                    'module_code' => $module->module_code,
                    'module_name' => $module->module_name,
                    'credits' => $module->credits,
                    'category' => 'common',
                    'track_id' => null,
                    'available' => $module->is_active && $inCurriculum,
                    'reason' => ! $module->is_active ? 'Module discontinued' : (! $inCurriculum ? 'Not in current curriculum' : null),
                ];
            })->values();
        }

        // Get available tracks for current year (for assignment options) with their modules
        $availableTracks = DB::table('tracks')
            ->where('is_active', true)
            ->whereExists(function ($q) use ($currentYear) {
                $q->select(DB::raw(1))
                    ->from('track_modules')
                    ->whereColumn('track_modules.track_id', 'tracks.track_id')
                    ->where('track_modules.year_id', $currentYear->year_id);
            })
            ->select('track_id', 'track_name', 'track_code', 'color_hex')
            ->get()
            ->map(function ($track) use ($currentYear) {
                // Get modules for this track in current year
                // CORE modules always included, OPTIONAL only if is_selectable = true (form config)
                $modules = DB::table('track_modules as tm')
                    ->join('modules as m', 'tm.module_id', '=', 'm.module_id')
                    ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                    ->where('tm.track_id', $track->track_id)
                    ->where('tm.year_id', $currentYear->year_id)
                    ->where('m.is_active', true)
                    // Include CORE modules always, OPTIONAL only if selectable in form config
                    ->where(function ($q) {
                        $q->where('mt.type_name', 'CORE')
                            ->orWhere(function ($q2) {
                                $q2->where('mt.type_name', 'OPTIONAL')
                                    ->where('tm.is_selectable', true);
                            });
                    })
                    ->select('m.module_id', 'm.module_code', 'm.module_name', 'm.credits', 'mt.type_name as module_type')
                    ->orderByRaw("CASE WHEN mt.type_name = 'CORE' THEN 1 WHEN mt.type_name = 'OPTIONAL' THEN 2 ELSE 3 END")
                    ->get();

                // Selection rule for mandatory/extra counts (for admin edit enrollment)
                $selectionRule = DB::table('track_selection_rules')
                    ->where('track_id', $track->track_id)
                    ->where('year_id', $currentYear->year_id)
                    ->where('selection_group', 1)
                    ->first();
                $mandatoryCount = $selectionRule?->min_required ?? 2;
                $optionalModules = $modules->where('module_type', 'OPTIONAL')->values();
                $totalOptional = $optionalModules->count();
                $effectiveExtra = max(0, min($mandatoryCount, $totalOptional - $mandatoryCount));
                $totalRequired = $mandatoryCount + $effectiveExtra;

                return [
                    'track_id' => $track->track_id,
                    'track_name' => $track->track_name,
                    'track_code' => $track->track_code,
                    'color_hex' => $track->color_hex,
                    'modules' => $modules,
                    'optional_requirement' => [
                        'mandatory_count' => $mandatoryCount,
                        'effective_extra' => $effectiveExtra,
                        'total_required' => $totalRequired,
                    ],
                ];
            });

        // For active students, get their current selections to pre-populate the form
        $currentSelections = null;
        if (! $isArchived) {
            $currentTrackPrefs = DB::table('student_track_preferences as stp')
                ->join('tracks as t', 'stp.track_id', '=', 't.track_id')
                ->where('stp.user_id', $userId)
                ->where('stp.year_id', $currentYear->year_id)
                ->select('t.track_id', 't.track_name', 'stp.preference_rank', 'stp.status')
                ->orderBy('stp.preference_rank')
                ->get();

            // Get student's optional module preferences WITH category and track info
            $currentModulePrefs = DB::table('student_module_preferences as smp')
                ->join('modules as m', 'smp.module_id', '=', 'm.module_id')
                ->where('smp.user_id', $userId)
                ->where('smp.year_id', $currentYear->year_id)
                ->select('smp.module_id', 'smp.category', 'smp.track_id', 'm.module_code', 'm.module_name', 'm.credits')
                ->get();

            if ($currentTrackPrefs->count() > 0) {
                $primaryTrack = $currentTrackPrefs->where('preference_rank', 1)->first();
                $secondaryTrack = $currentTrackPrefs->where('preference_rank', 2)->first();

                $intakeRow = DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->where('year_id', $currentYear->year_id)
                    ->first();
                $isPartialEnrollment = (bool) ($intakeRow?->is_partial_enrollment ?? false);

                // CORE modules: full enrollment = all from track; partial = only what student has stored
                $selectedTrackIds = $currentTrackPrefs->pluck('track_id')->toArray();
                if ($isPartialEnrollment) {
                    $coreModulePrefs = $currentModulePrefs->filter(function ($m) use ($currentYear) {
                        $type = DB::table('track_modules as tm')
                            ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                            ->where('tm.module_id', $m->module_id)
                            ->where('tm.track_id', $m->track_id)
                            ->where('tm.year_id', $currentYear->year_id)
                            ->value('mt.type_name');

                        return $type === 'CORE';
                    })->map(function ($m) {
                        return ['module_id' => $m->module_id, 'track_id' => $m->track_id];
                    })->values()->toArray();
                } else {
                    $coreModulePrefs = DB::table('track_modules as tm')
                        ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                        ->join('modules as m', 'tm.module_id', '=', 'm.module_id')
                        ->where('tm.year_id', $currentYear->year_id)
                        ->whereIn('tm.track_id', $selectedTrackIds)
                        ->where('mt.type_name', 'CORE')
                        ->select('tm.module_id', 'tm.track_id', 'm.module_code', 'm.module_name', 'm.credits')
                        ->get()
                        ->map(function ($m) {
                            return ['module_id' => $m->module_id, 'track_id' => $m->track_id];
                        })->toArray();
                }

                // COMMON modules: full = all common; partial = only what student has stored
                $commonTypeIdLocal = \App\Models\ModuleType::where('type_name', \App\Models\ModuleType::COMMON_ALL)->value('type_id');
                $allCommonIds = $commonTypeIdLocal ? DB::table('track_modules')
                    ->where('module_type_id', $commonTypeIdLocal)
                    ->where('year_id', $currentYear->year_id)
                    ->distinct()
                    ->pluck('module_id')
                    ->toArray() : [];
                if ($isPartialEnrollment) {
                    $commonModulePrefs = $currentModulePrefs->filter(function ($m) use ($allCommonIds) {
                        return in_array($m->module_id, $allCommonIds);
                    })->map(function ($m) {
                        return ['module_id' => $m->module_id, 'track_id' => $m->track_id];
                    })->values()->toArray();
                } else {
                    $primaryTrackId = $primaryTrack ? $primaryTrack->track_id : null;
                    $commonModulePrefs = array_map(function ($moduleId) use ($primaryTrackId) {
                        return ['module_id' => $moduleId, 'track_id' => $primaryTrackId];
                    }, $allCommonIds);
                }

                // Optional/fallback: exclude CORE and COMMON for partial (they have their own prefs)
                $optionalModulePrefs = $currentModulePrefs->where('category', 'mandatory')->filter(function ($m) use ($isPartialEnrollment, $currentYear, $allCommonIds) {
                    if (! $isPartialEnrollment) {
                        return true;
                    }
                    if (in_array($m->module_id, $allCommonIds)) {
                        return false;
                    }
                    $type = DB::table('track_modules as tm')
                        ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                        ->where('tm.module_id', $m->module_id)->where('tm.track_id', $m->track_id)
                        ->where('tm.year_id', $currentYear->year_id)->value('mt.type_name');

                    return $type !== 'CORE';
                })->map(function ($m) {
                    return ['module_id' => $m->module_id, 'track_id' => $m->track_id];
                })->values()->toArray();
                $fallbackModulePrefs = $currentModulePrefs->where('category', 'extra')->filter(function ($m) use ($isPartialEnrollment, $currentYear, $allCommonIds) {
                    if (! $isPartialEnrollment) {
                        return true;
                    }
                    if (in_array($m->module_id, $allCommonIds)) {
                        return false;
                    }
                    $type = DB::table('track_modules as tm')
                        ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                        ->where('tm.module_id', $m->module_id)->where('tm.track_id', $m->track_id)
                        ->where('tm.year_id', $currentYear->year_id)->value('mt.type_name');

                    return $type !== 'CORE';
                })->map(function ($m) {
                    return ['module_id' => $m->module_id, 'track_id' => $m->track_id];
                })->values()->toArray();

                // Build module_ids as array of {module_id, track_id} objects for pre-ticking
                // Pre-tick: CORE + COMMON + mandatory optionals + fallbacks (ALL student selections)
                $preTickedModules = array_merge($coreModulePrefs, $commonModulePrefs, $optionalModulePrefs, $fallbackModulePrefs);

                // Build full modules array with all details for easier consumption
                $allModuleIds = array_unique(array_column($preTickedModules, 'module_id'));
                $modulesDetails = DB::table('modules')
                    ->whereIn('module_id', $allModuleIds)
                    ->select('module_id', 'module_code', 'module_name', 'credits')
                    ->get()
                    ->keyBy('module_id');

                // Build modules array with track_id and category
                $modules = [];
                foreach ($preTickedModules as $pref) {
                    $moduleId = $pref['module_id'];
                    $moduleDetail = $modulesDetails->get($moduleId);
                    if ($moduleDetail) {
                        // Determine category: common, core, or optional/fallback
                        $category = 'core';
                        if (in_array($moduleId, $allCommonIds)) {
                            $category = 'common';
                        } else {
                            $prefRecord = $currentModulePrefs->firstWhere('module_id', $moduleId);
                            if ($prefRecord) {
                                $category = $prefRecord->category; // 'mandatory' or 'extra'
                            }
                        }

                        $modules[] = [
                            'module_id' => $moduleId,
                            'module_code' => $moduleDetail->module_code,
                            'module_name' => $moduleDetail->module_name,
                            'credits' => $moduleDetail->credits,
                            'track_id' => $pref['track_id'],
                            'category' => $category,
                        ];
                    }
                }

                $currentSelections = [
                    'primary_track_id' => $primaryTrack ? $primaryTrack->track_id : null,
                    'secondary_track_id' => $secondaryTrack ? $secondaryTrack->track_id : null,
                    'modules' => $modules, // Full module details with track_id and category
                    'module_prefs' => $preTickedModules, // Pre-tick: {module_id, track_id}[]
                    'optional_module_prefs' => $optionalModulePrefs, // Preferred optionals with track context
                    'fallback_module_prefs' => $fallbackModulePrefs, // Fallbacks with track context
                    'core_module_prefs' => $coreModulePrefs, // Core modules with track context
                    'common_module_prefs' => $commonModulePrefs, // Common modules (COMMON_ALL) with track context
                    'is_partial_enrollment' => (bool) ($intakeRow?->is_partial_enrollment ?? false),
                    // Legacy arrays for backwards compatibility (without track context)
                    'module_ids' => array_unique(array_column($preTickedModules, 'module_id')),
                    'optional_module_ids' => array_unique(array_column($optionalModulePrefs, 'module_id')),
                    'fallback_module_ids' => array_unique(array_column($fallbackModulePrefs, 'module_id')),
                    'core_module_ids' => array_unique(array_column($coreModulePrefs, 'module_id')),
                    'status' => $primaryTrack ? $primaryTrack->status : null,
                ];
            }
        } else {
            // Archived/returning students: pre-fill form with their previous year's selections
            if ($trackPrefs->count() > 0) {
                $primaryTrack = $trackPrefs->where('preference_rank', 1)->first();
                $secondaryTrack = $trackPrefs->where('preference_rank', 2)->first();
                $optionalModulePrefs = $modulePrefs->where('category', 'mandatory')->map(function ($m) {
                    return ['module_id' => $m->module_id, 'track_id' => $m->track_id];
                })->values()->toArray();
                $fallbackModulePrefs = $modulePrefs->where('category', 'extra')->map(function ($m) {
                    return ['module_id' => $m->module_id, 'track_id' => $m->track_id];
                })->values()->toArray();
                $coreModulePrefs = $coreModules->map(function ($m) {
                    return ['module_id' => $m->module_id, 'track_id' => $m->track_id];
                })->toArray();
                // Common modules: all from current year (for prefill when returning)
                $archivedCommonTypeId = \App\Models\ModuleType::where('type_name', \App\Models\ModuleType::COMMON_ALL)->value('type_id');
                $archivedCommonPrefs = [];
                if ($archivedCommonTypeId && $primaryTrack) {
                    $archivedCommonIds = DB::table('track_modules')
                        ->where('module_type_id', $archivedCommonTypeId)
                        ->where('year_id', $currentYear->year_id)
                        ->distinct()
                        ->pluck('module_id')
                        ->toArray();
                    $archivedCommonPrefs = array_map(fn ($id) => ['module_id' => $id, 'track_id' => $primaryTrack->track_id], $archivedCommonIds);
                }
                $currentSelections = [
                    'primary_track_id' => $primaryTrack ? $primaryTrack->track_id : null,
                    'secondary_track_id' => $secondaryTrack ? $secondaryTrack->track_id : null,
                    'optional_module_prefs' => $optionalModulePrefs,
                    'fallback_module_prefs' => $fallbackModulePrefs,
                    'core_module_prefs' => $coreModulePrefs,
                    'common_module_prefs' => $archivedCommonPrefs,
                    'is_partial_enrollment' => (bool) ($archivedIntake->is_partial_enrollment ?? false),
                ];
            }
        }

        // Common modules (COMMON_ALL) for edit enrollment form - pre-picked like core
        $commonTypeId = \App\Models\ModuleType::where('type_name', \App\Models\ModuleType::COMMON_ALL)->value('type_id');
        $commonModules = collect();
        if ($commonTypeId) {
            $commonModules = DB::table('track_modules as tm')
                ->join('modules as m', 'tm.module_id', '=', 'm.module_id')
                ->where('tm.module_type_id', $commonTypeId)
                ->where('tm.year_id', $currentYear->year_id)
                ->where('m.is_active', true)
                ->select('m.module_id', 'm.module_code', 'm.module_name', 'm.credits')
                ->distinct()
                ->get();
        }

        return response()->json([
            'student' => [
                'user_id' => $student->user_id,
                'registration_number' => $user->registration_number ?? null,
                'name' => trim($student->first_name.' '.$student->last_name),
                'email' => $student->email,
                'previous_year' => $student->year_label,
                'archived_at' => $student->archived_at,
            ],
            'is_archived' => $isArchived, // false for active students, true for archived
            'current_selections' => $currentSelections, // Active student's current choices
            'compatibility' => [
                'tracks' => $isArchived ? $tracksCompatibility : [],
                'modules' => $isArchived ? $modulesCompatibility : [],
                'common_modules' => $isArchived ? $commonModulesCompatibility : [],
            ],
            'available_tracks' => $availableTracks,
            'common_modules' => $commonModules,
            'current_year' => $currentYear->year_label,
        ]);
    }

    /**
     * Admin override: directly assign track and module preferences for a student.
     * Used for returning students who need specific module assignments.
     */
    public function adminOverridePreferences(Request $request, $userId): JsonResponse
    {
        $validated = $request->validate([
            'track_id' => 'required|exists:tracks,track_id',
            'secondary_track_id' => 'nullable|exists:tracks,track_id',
            // Accept either old format (module_ids) or new format (primary_module_ids + secondary_module_ids)
            'module_ids' => 'sometimes|array',
            'module_ids.*' => 'exists:modules,module_id',
            'primary_module_ids' => 'sometimes|array',
            'primary_module_ids.*' => 'exists:modules,module_id',
            'secondary_module_ids' => 'sometimes|array',
            'secondary_module_ids.*' => 'exists:modules,module_id',
            'is_partial_enrollment' => 'boolean',
            'admin_notes' => 'nullable|string|max:1000',
        ]);

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();

        if (! $currentYear) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $adminUser = $request->user();
        $trackId = $validated['track_id'];
        $secondaryTrackId = $validated['secondary_track_id'] ?? null;
        $isPartialEnrollment = $validated['is_partial_enrollment'] ?? false;
        $adminNotes = $validated['admin_notes'] ?? null;

        // Handle both old and new format
        if (isset($validated['primary_module_ids'])) {
            // New format: separate arrays per track
            $primaryModuleIds = $validated['primary_module_ids'];
            $secondaryModuleIds = $validated['secondary_module_ids'] ?? [];
            $moduleIds = array_unique(array_merge($primaryModuleIds, $secondaryModuleIds));

            // Validate primary_module_ids all belong to the primary track's curriculum
            if (! empty($primaryModuleIds)) {
                $validPrimaryIds = DB::table('track_modules')
                    ->where('track_id', $trackId)
                    ->where('year_id', $currentYear->year_id)
                    ->whereIn('module_id', $primaryModuleIds)
                    ->pluck('module_id')
                    ->toArray();
                $invalidPrimaryIds = array_diff($primaryModuleIds, $validPrimaryIds);
                if (! empty($invalidPrimaryIds)) {
                    $invalidNames = DB::table('modules')
                        ->whereIn('module_id', $invalidPrimaryIds)
                        ->pluck('module_name')
                        ->toArray();

                    return response()->json([
                        'message' => 'Some modules do not belong to the selected primary track curriculum',
                        'invalid_modules' => $invalidNames,
                    ], 422);
                }
            }

            // Validate secondary_module_ids all belong to the secondary track's curriculum
            if (! empty($secondaryModuleIds) && $secondaryTrackId) {
                $validSecondaryIds = DB::table('track_modules')
                    ->where('track_id', $secondaryTrackId)
                    ->where('year_id', $currentYear->year_id)
                    ->whereIn('module_id', $secondaryModuleIds)
                    ->pluck('module_id')
                    ->toArray();
                $invalidSecondaryIds = array_diff($secondaryModuleIds, $validSecondaryIds);
                if (! empty($invalidSecondaryIds)) {
                    $invalidNames = DB::table('modules')
                        ->whereIn('module_id', $invalidSecondaryIds)
                        ->pluck('module_name')
                        ->toArray();

                    return response()->json([
                        'message' => 'Some modules do not belong to the selected secondary track curriculum',
                        'invalid_modules' => $invalidNames,
                    ], 422);
                }
            }
        } else {
            // Old format: flat list (for backwards compatibility)
            // We need to intelligently split by track
            $moduleIds = $validated['module_ids'] ?? [];
            $primaryModuleIds = [];
            $secondaryModuleIds = [];

            foreach ($moduleIds as $moduleId) {
                // Check which track this module belongs to
                $inPrimary = DB::table('track_modules')
                    ->where('module_id', $moduleId)
                    ->where('track_id', $trackId)
                    ->where('year_id', $currentYear->year_id)
                    ->exists();

                $inSecondary = $secondaryTrackId ? DB::table('track_modules')
                    ->where('module_id', $moduleId)
                    ->where('track_id', $secondaryTrackId)
                    ->where('year_id', $currentYear->year_id)
                    ->exists() : false;

                // If in both tracks, prefer primary (for backward compatibility)
                if ($inPrimary) {
                    $primaryModuleIds[] = $moduleId;
                } elseif ($inSecondary) {
                    $secondaryModuleIds[] = $moduleId;
                } else {
                    // Module doesn't belong to either track - put in primary as fallback
                    $primaryModuleIds[] = $moduleId;
                }
            }
        }

        // === VALIDATION: Enforce form config rules ===
        // Partial enrollment: admin can pick any module(s) - skip strict validation.
        // Full enrollment: require all CORE modules (pre-ticked in UI) + validate optional count.
        if (! $isPartialEnrollment) {
            // Get all CORE modules for the selected tracks - required for full enrollment
            $selectedTrackIds = array_filter([$trackId, $secondaryTrackId]);
            $coreModules = DB::table('track_modules as tm')
                ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                ->where('tm.year_id', $currentYear->year_id)
                ->whereIn('tm.track_id', $selectedTrackIds)
                ->where('mt.type_name', 'CORE')
                ->pluck('tm.module_id')
                ->toArray();

            // Full enrollment: CORE modules must be included (pre-ticked in UI, sent with request)
            $missingCoreModules = array_diff($coreModules, $moduleIds);
            if (! empty($missingCoreModules)) {
                $missingNames = DB::table('modules')
                    ->whereIn('module_id', $missingCoreModules)
                    ->pluck('module_name')
                    ->toArray();

                return response()->json([
                    'message' => 'All CORE modules must be selected',
                    'missing_core_modules' => $missingNames,
                ], 422);
            }

            // Full enrollment: COMMON modules must be included (pre-picked like core)
            $commonTypeIdOverride = \App\Models\ModuleType::where('type_name', \App\Models\ModuleType::COMMON_ALL)->value('type_id');
            $commonModuleIds = [];
            if ($commonTypeIdOverride) {
                $commonModuleIds = DB::table('track_modules')
                    ->where('module_type_id', $commonTypeIdOverride)
                    ->where('year_id', $currentYear->year_id)
                    ->distinct()
                    ->pluck('module_id')
                    ->toArray();
            }
            $missingCommonModules = array_diff($commonModuleIds, $moduleIds);
            if (! empty($missingCommonModules)) {
                $missingCommonNames = DB::table('modules')
                    ->whereIn('module_id', $missingCommonModules)
                    ->pluck('module_name')
                    ->toArray();

                return response()->json([
                    'message' => 'All common modules must be selected',
                    'missing_common_modules' => $missingCommonNames,
                ], 422);
            }

            // Get selection rules for min/max optional modules
            $primarySelectionRule = DB::table('track_selection_rules')
                ->where('track_id', $trackId)
                ->where('year_id', $currentYear->year_id)
                ->where('selection_group', 1)
                ->first();
            $primaryMinRequired = $primarySelectionRule?->min_required ?? 2;

            $primaryTotalOptional = DB::table('track_modules as tm')
                ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                ->where('tm.year_id', $currentYear->year_id)
                ->where('tm.track_id', $trackId)
                ->where('mt.type_name', 'OPTIONAL')
                ->where('tm.is_selectable', true)
                ->count();
            $primaryEffectiveExtra = max(0, min($primaryMinRequired, $primaryTotalOptional - $primaryMinRequired));
            $primaryTotalRequired = $primaryMinRequired + $primaryEffectiveExtra;

            $secondaryMinRequired = 0;
            $secondaryTotalRequired = 0;
            if ($secondaryTrackId) {
                $secondarySelectionRule = DB::table('track_selection_rules')
                    ->where('track_id', $secondaryTrackId)
                    ->where('year_id', $currentYear->year_id)
                    ->where('selection_group', 1)
                    ->first();
                $secondaryMinRequired = $secondarySelectionRule?->min_required ?? 1;
                $secondaryTotalOptional = DB::table('track_modules as tm')
                    ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                    ->where('tm.year_id', $currentYear->year_id)
                    ->where('tm.track_id', $secondaryTrackId)
                    ->where('mt.type_name', 'OPTIONAL')
                    ->where('tm.is_selectable', true)
                    ->count();
                $secondaryEffectiveExtra = max(0, min($secondaryMinRequired, $secondaryTotalOptional - $secondaryMinRequired));
                $secondaryTotalRequired = $secondaryMinRequired + $secondaryEffectiveExtra;
            }

            // Count optional modules provided for primary track
            // FIX: Use ONLY primary_module_ids for this count to prevent secondary modules counting towards primary
            $primaryOptionalModules = DB::table('track_modules as tm')
                ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                ->where('tm.year_id', $currentYear->year_id)
                ->where('tm.track_id', $trackId)
                ->whereIn('mt.type_name', ['OPTIONAL', 'REPLACEMENT_OPTIONAL'])
                ->whereIn('tm.module_id', $primaryModuleIds) // Use track-specific list
                ->count();

            // Remove Debug Log
            /*
            \Illuminate\Support\Facades\Log::info("Admin Override Validation Debug:", [
                'is_partial' => $isPartialEnrollment,
                'track_id' => $trackId,
                'module_ids' => $moduleIds,
                'primary_ids' => $primaryModuleIds,
                'min_required' => $primaryMinRequired,
                'count_found' => $primaryOptionalModules
            ]);
            */

            if ($primaryOptionalModules < $primaryMinRequired) {
                return response()->json([
                    'message' => "Primary track requires at least {$primaryMinRequired} optional module(s)",
                    'required' => $primaryMinRequired,
                    'provided' => $primaryOptionalModules,
                ], 422);
            }

            if ($primaryOptionalModules > (int) $primaryTotalRequired) {
                return response()->json([
                    'message' => "Primary track allows at most {$primaryTotalRequired} optional module(s) ({$primaryMinRequired} mandatory + {$primaryEffectiveExtra} backup). You selected {$primaryOptionalModules}.",
                    'max_allowed' => $primaryTotalRequired,
                    'provided' => $primaryOptionalModules,
                ], 422);
            }

            // Check secondary track optional requirements if applicable
            if ($secondaryTrackId && $secondaryMinRequired > 0) {
                $secondaryOptionalModules = DB::table('track_modules as tm')
                    ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                    ->where('tm.year_id', $currentYear->year_id)
                    ->where('tm.track_id', $secondaryTrackId)
                    ->whereIn('mt.type_name', ['OPTIONAL', 'REPLACEMENT_OPTIONAL'])
                    ->whereIn('tm.module_id', $secondaryModuleIds) // Use track-specific list
                    ->count();

                if ($secondaryOptionalModules < $secondaryMinRequired) {
                    return response()->json([
                        'message' => "Secondary track requires at least {$secondaryMinRequired} optional module(s)",
                        'required' => $secondaryMinRequired,
                        'provided' => $secondaryOptionalModules,
                    ], 422);
                }
                if ($secondaryOptionalModules > (int) $secondaryTotalRequired) {
                    return response()->json([
                        'message' => "Secondary track allows at most {$secondaryTotalRequired} optional module(s). You selected {$secondaryOptionalModules}.",
                        'max_allowed' => $secondaryTotalRequired,
                        'provided' => $secondaryOptionalModules,
                    ], 422);
                }
            }
        }

        // === END VALIDATION ===

        DB::transaction(function () use ($userId, $currentYear, $trackId, $secondaryTrackId, $moduleIds, $primaryModuleIds, $secondaryModuleIds, $isPartialEnrollment, $adminNotes, $adminUser) {
            // Ensure intake row exists for current year
            $intake = DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->first();

            if (! $intake) {
                // Find any previous intake row to copy email fields from
                $previous = DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->orderByDesc('year_id')
                    ->first();

                $email = $previous?->email;

                DB::table('intake_students')->insert([
                    'user_id' => $userId,
                    'year_id' => $currentYear->year_id,
                    'email' => $email,
                    'email_canonical' => $email ? strtolower(trim($email)) : null,
                    'is_active' => true,
                    'is_partial_enrollment' => $isPartialEnrollment,
                    'admin_notes' => $adminNotes,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            } else {
                DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->where('year_id', $currentYear->year_id)
                    ->update([
                        'is_active' => true,
                        'is_partial_enrollment' => $isPartialEnrollment,
                        'admin_notes' => $adminNotes,
                        'archived_at' => null,
                        'updated_at' => now(),
                    ]);
            }

            // Mark old year records as archived
            DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', '!=', $currentYear->year_id)
                ->whereNull('archived_at')
                ->update([
                    'archived_at' => now(),
                    'updated_at' => now(),
                ]);

            // === CAPTURE OLD STATE FOR LOGGING ===
            $originalTracks = DB::table('student_track_preferences')
                ->join('tracks', 'student_track_preferences.track_id', '=', 'tracks.track_id')
                ->where('student_track_preferences.user_id', $userId)
                ->where('student_track_preferences.year_id', $currentYear->year_id)
                ->pluck('tracks.track_name', 'student_track_preferences.preference_rank');

            $originalModuleIds = DB::table('student_module_preferences')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->pluck('module_id')
                ->toArray();

            // Capture original preferences for metadata (full audit)
            $originalTrackPrefsMetadata = DB::table('student_track_preferences')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->pluck('track_id')
                ->toArray();

            $originalModulePrefsMetadata = DB::table('student_module_preferences')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->select('module_id', 'track_id', 'category')
                ->get()
                ->toArray();

            // Clear any existing preferences for current year
            DB::table('student_track_preferences')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->delete();

            DB::table('student_module_preferences')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->delete();

            // Create primary track preference
            DB::table('student_track_preferences')->insert([
                'user_id' => $userId,
                'track_id' => $trackId,
                'year_id' => $currentYear->year_id,
                'preference_rank' => 1,
                'status' => 'submitted',
                'submitted_at' => now(),
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            // Create secondary track preference if provided
            if ($secondaryTrackId) {
                DB::table('student_track_preferences')->insert([
                    'user_id' => $userId,
                    'track_id' => $secondaryTrackId,
                    'year_id' => $currentYear->year_id,
                    'preference_rank' => 2,
                    'status' => 'submitted',
                    'submitted_at' => now(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            // Get the selection rule for the track to determine mandatory vs extra cutoff
            // Get selection rules for EACH track separately
            $primarySelectionRule = DB::table('track_selection_rules')
                ->where('track_id', $trackId)
                ->where('year_id', $currentYear->year_id)
                ->where('selection_group', 1)
                ->first();
            $primaryMinRequired = $primarySelectionRule?->min_required ?? 2;

            $secondaryMinRequired = 0;
            if ($secondaryTrackId) {
                $secondarySelectionRule = DB::table('track_selection_rules')
                    ->where('track_id', $secondaryTrackId)
                    ->where('year_id', $currentYear->year_id)
                    ->where('selection_group', 1)
                    ->first();
                $secondaryMinRequired = $secondarySelectionRule?->min_required ?? 1;
            }

            // Track-specific counters for optional modules
            $primaryOptionalIndex = 0;
            $secondaryOptionalIndex = 0;
            // Counters for CORE/COMMON - each needs unique preference_rank (constraint: user_track_status_rank_year_unique)
            $primaryCoreRank = 9000;
            $primaryCommonRank = 8000;
            $secondaryCoreRank = 9000;

            // Process PRIMARY track modules
            foreach ($primaryModuleIds as $index => $moduleId) {
                // Determine module type for primary track (check any track - common may be in multiple)
                $moduleType = DB::table('track_modules as tm')
                    ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                    ->where('tm.module_id', $moduleId)
                    ->where('tm.track_id', $trackId)
                    ->where('tm.year_id', $currentYear->year_id)
                    ->value('mt.type_name');
                if ($moduleType === null) {
                    $moduleType = DB::table('track_modules as tm')
                        ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                        ->where('tm.module_id', $moduleId)
                        ->where('tm.year_id', $currentYear->year_id)
                        ->value('mt.type_name');
                }

                // CORE modules are NOT stored UNLESS partial enrollment
                if ($moduleType === 'CORE' && ! $isPartialEnrollment) {
                    continue;
                }

                // CORE modules (partial enrollment): store but do NOT consume optional slots - must not increment primaryOptionalIndex
                // Each needs unique preference_rank (constraint: user_track_status_rank_year_unique)
                if ($moduleType === 'CORE' && $isPartialEnrollment) {
                    DB::table('student_module_preferences')->insert([
                        'user_id' => $userId,
                        'module_id' => $moduleId,
                        'track_id' => $trackId,
                        'year_id' => $currentYear->year_id,
                        'preference_rank' => $primaryCoreRank++,
                        'category' => 'mandatory',
                        'status' => 'submitted',
                        'submitted_at' => now(),
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);

                    continue;
                }

                // COMMON modules: store for partial, skip for full (like core); do NOT count toward optional slots
                // Each needs unique preference_rank (constraint: user_track_status_rank_year_unique)
                if ($moduleType === 'COMMON_ALL') {
                    if (! $isPartialEnrollment) {
                        continue;
                    }
                    $category = 'mandatory'; // Required for student, stored for partial
                    DB::table('student_module_preferences')->insert([
                        'user_id' => $userId,
                        'module_id' => $moduleId,
                        'track_id' => $trackId,
                        'year_id' => $currentYear->year_id,
                        'preference_rank' => $primaryCommonRank++,
                        'category' => $category,
                        'status' => 'submitted',
                        'submitted_at' => now(),
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);

                    continue;
                }

                // Assign category based on order for optional modules
                $category = $primaryOptionalIndex < $primaryMinRequired ? 'mandatory' : 'extra';
                $primaryOptionalIndex++;

                DB::table('student_module_preferences')->insert([
                    'user_id' => $userId,
                    'module_id' => $moduleId,
                    'track_id' => $trackId,
                    'year_id' => $currentYear->year_id,
                    'preference_rank' => $primaryOptionalIndex, // Use counter, not array index
                    'category' => $category,
                    'status' => 'submitted',
                    'submitted_at' => now(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            // Process SECONDARY track modules
            if ($secondaryTrackId && ! empty($secondaryModuleIds)) {
                foreach ($secondaryModuleIds as $index => $moduleId) {
                    // Determine module type for secondary track
                    $moduleType = DB::table('track_modules as tm')
                        ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                        ->where('tm.module_id', $moduleId)
                        ->where('tm.track_id', $secondaryTrackId)
                        ->where('tm.year_id', $currentYear->year_id)
                        ->value('mt.type_name');
                    if ($moduleType === null) {
                        $moduleType = DB::table('track_modules as tm')
                            ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
                            ->where('tm.module_id', $moduleId)
                            ->where('tm.year_id', $currentYear->year_id)
                            ->value('mt.type_name');
                    }

                    // CORE modules are NOT stored UNLESS partial enrollment
                    if ($moduleType === 'CORE' && ! $isPartialEnrollment) {
                        continue;
                    }

                    // CORE modules (partial enrollment): store but do NOT consume optional slots
                    // Each needs unique preference_rank (constraint: user_track_status_rank_year_unique)
                    if ($moduleType === 'CORE' && $isPartialEnrollment) {
                        DB::table('student_module_preferences')->insert([
                            'user_id' => $userId,
                            'module_id' => $moduleId,
                            'track_id' => $secondaryTrackId,
                            'year_id' => $currentYear->year_id,
                            'preference_rank' => $secondaryCoreRank++,
                            'category' => 'mandatory',
                            'status' => 'submitted',
                            'submitted_at' => now(),
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);

                        continue;
                    }

                    // COMMON modules: store for partial only; common are global, typically in primary - skip here to avoid duplicates
                    if ($moduleType === 'COMMON_ALL') {
                        continue;
                    }

                    // Assign category based on order
                    $category = $secondaryOptionalIndex < $secondaryMinRequired ? 'mandatory' : 'extra';
                    $secondaryOptionalIndex++;

                    DB::table('student_module_preferences')->insert([
                        'user_id' => $userId,
                        'module_id' => $moduleId,
                        'track_id' => $secondaryTrackId,
                        'year_id' => $currentYear->year_id,
                        'preference_rank' => $secondaryOptionalIndex, // Use counter, not array index
                        'category' => $category,
                        'status' => 'submitted',
                        'submitted_at' => now(),
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }

            // Mark enrollment as completed
            DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->update(['enrollment_completed_at' => now()]);

            // === CALCULATE DIFF AND LOG ===

            // Fetch names for new tracks
            $newTrackName = DB::table('tracks')->where('track_id', $trackId)->value('track_name');
            $newSecondaryTrackName = $secondaryTrackId ? DB::table('tracks')->where('track_id', $secondaryTrackId)->value('track_name') : null;

            // Fetch module names for diff
            $allRelevantModuleIds = array_unique(array_merge($originalModuleIds, $moduleIds));
            $moduleNames = DB::table('modules')
                ->whereIn('module_id', $allRelevantModuleIds)
                ->pluck('module_name', 'module_id');

            $changes = [];

            // Track Diff
            $oldPrimary = $originalTracks[1] ?? 'None';
            if ($oldPrimary !== $newTrackName) {
                $changes[] = "Primary Track: '{$oldPrimary}' -> '{$newTrackName}'";
            }

            $oldSecondary = $originalTracks[2] ?? 'None';
            $newSecondary = $newSecondaryTrackName ?? 'None';
            if ($oldSecondary !== $newSecondary) {
                $changes[] = "Secondary Track: '{$oldSecondary}' -> '{$newSecondary}'";
            }

            // Module Diff
            $addedModules = array_diff($moduleIds, $originalModuleIds);
            $removedModules = array_diff($originalModuleIds, $moduleIds);

            if (! empty($addedModules)) {
                $addedNames = collect($addedModules)->map(fn ($id) => $moduleNames[$id] ?? $id)->implode(', ');
                $changes[] = "Added modules ({$addedNames})";
            }

            if (! empty($removedModules)) {
                $removedNames = collect($removedModules)->map(fn ($id) => $moduleNames[$id] ?? $id)->implode(', ');
                $changes[] = "Removed modules ({$removedNames})";
            }

            if ($isPartialEnrollment) {
                $changes[] = 'Marked as Partial Enrollment';
            }

            if (empty($changes)) {
                $description = 'Admin override applied (no effective changes)';
            } else {
                $description = 'Admin Override: '.implode('; ', $changes);
            }

            // Log activity with full audit details
            ActivityLog::log('student', $userId, 'admin_override', $description, [
                'year_id' => $currentYear->year_id,
                'track_id' => $trackId,
                'secondary_track_id' => $secondaryTrackId,
                'module_count' => count($moduleIds),
                'module_ids' => $moduleIds,
                'is_partial_enrollment' => $isPartialEnrollment,
                'original_track_ids' => $originalTrackPrefsMetadata,
                'original_modules' => $originalModulePrefsMetadata,
            ], $adminUser?->user_id);
        });

        // Send notification email to student
        $this->sendAdminModificationEmail($userId, $trackId, $secondaryTrackId, $moduleIds, $currentYear);

        return response()->json([
            'message' => 'Student preferences assigned successfully',
            'year' => $currentYear->year_label,
            'track_id' => $trackId,
            'module_count' => count($moduleIds),
            'is_partial_enrollment' => $isPartialEnrollment,
        ]);
    }

    /**
     * Send notification email when admin modifies student preferences
     */
    private function sendAdminModificationEmail($userId, $trackId, $secondaryTrackId, array $moduleIds, $currentYear): void
    {
        try {
            $template = EmailTemplate::getByKey('admin_modification');
            if (! $template || ! $template->is_active) {
                return;
            }

            $student = DB::table('users')->where('user_id', $userId)->first();
            if (! $student) {
                return;
            }

            $studentName = trim($student->first_name.' '.$student->last_name);
            $summary = $this->buildAdminModificationSummaryHtml($trackId, $secondaryTrackId, $moduleIds, $currentYear);

            $rendered = $template->render([
                'student_name' => $studentName,
                'modification_date' => now()->format('d M Y, H:i'),
                'selection_summary' => $summary,
            ]);

            Mail::to($student->email)->send(new GenericTemplateMail(
                $rendered['subject'],
                $rendered['body'],
                $studentName,
                $student->email,
                'admin_modification'
            ));
        } catch (\Exception $e) {
            Log::warning('Failed to send admin modification email: '.$e->getMessage());
        }
    }

    /**
     * Build HTML summary for admin modification email
     */
    private function buildAdminModificationSummaryHtml($trackId, $secondaryTrackId, array $moduleIds, $currentYear): string
    {
        $primaryTrack = DB::table('tracks')->where('track_id', $trackId)->first();
        $secondaryTrack = $secondaryTrackId ? DB::table('tracks')->where('track_id', $secondaryTrackId)->first() : null;
        $modules = DB::table('modules')->whereIn('module_id', $moduleIds)->pluck('module_name')->toArray();

        $html = '<ul>';
        $html .= "<li><strong>Primary Track:</strong> {$primaryTrack->track_name}</li>";
        if ($secondaryTrack) {
            $html .= "<li><strong>Secondary Track:</strong> {$secondaryTrack->track_name}</li>";
        }
        if (! empty($modules)) {
            $html .= '<li><strong>Modules:</strong><ul>';
            foreach ($modules as $name) {
                $html .= "<li>{$name}</li>";
            }
            $html .= '</ul></li>';
        }
        $html .= '</ul>';

        return $html;
    }

    /**
     * Update a student's profile information (registration number, name, email).
     */
    public function updateProfile(Request $request, string $userId): JsonResponse
    {
        try {
            $user = DB::table('users')->where('user_id', $userId)->first();
            if (! $user) {
                return response()->json(['message' => 'Student not found'], 404);
            }

            $validated = $request->validate([
                'registration_number' => 'sometimes|required|string|max:50',
                'first_name' => 'sometimes|required|string|max:255',
                'last_name' => 'sometimes|required|string|max:255',
                'email' => 'sometimes|required|email|max:255',
            ]);

            if (isset($validated['registration_number'])) {
                $regConflict = DB::table('users')
                    ->where('registration_number', $validated['registration_number'])
                    ->where('user_id', '!=', $userId)
                    ->exists();

                if ($regConflict) {
                    return response()->json([
                        'message' => 'Validation failed',
                        'errors' => ['registration_number' => ['This registration number is already assigned to another student.']],
                    ], 422);
                }
            }

            if (isset($validated['email'])) {
                $emailConflict = DB::table('users')
                    ->where('email', strtolower(trim($validated['email'])))
                    ->where('user_id', '!=', $userId)
                    ->exists();

                if ($emailConflict) {
                    return response()->json([
                        'message' => 'Validation failed',
                        'errors' => ['email' => ['This email is already assigned to another user.']],
                    ], 422);
                }
                $validated['email'] = strtolower(trim($validated['email']));
            }

            $changes = [];
            if (isset($validated['registration_number']) && $validated['registration_number'] !== $user->registration_number) {
                $changes[] = "registration number from '{$user->registration_number}' to '{$validated['registration_number']}'";
            }
            if (isset($validated['first_name']) && $validated['first_name'] !== $user->first_name) {
                $changes[] = "first name from '{$user->first_name}' to '{$validated['first_name']}'";
            }
            if (isset($validated['last_name']) && $validated['last_name'] !== $user->last_name) {
                $changes[] = "last name from '{$user->last_name}' to '{$validated['last_name']}'";
            }
            if (isset($validated['email']) && $validated['email'] !== $user->email) {
                $changes[] = "email from '{$user->email}' to '{$validated['email']}'";
            }

            if (empty($changes)) {
                return response()->json(['message' => 'No changes detected']);
            }

            $updateData = $validated;
            $updateData['updated_at'] = now();
            DB::table('users')->where('user_id', $userId)->update($updateData);

            if (isset($validated['email']) && $validated['email'] !== $user->email) {
                DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->update([
                        'email' => $validated['email'],
                        'email_canonical' => strtolower(trim($validated['email'])),
                        'updated_at' => now(),
                    ]);
            }

            $studentName = ($validated['first_name'] ?? $user->first_name).' '.($validated['last_name'] ?? $user->last_name);
            ActivityLog::create([
                'action' => 'student_profile_updated',
                'description' => "Updated {$studentName}: ".implode(', ', $changes),
                'performed_by' => $request->user()?->user_id,
                'loggable_type' => 'student',
                'loggable_id' => $userId,
            ]);

            $updatedUser = DB::table('users')->where('user_id', $userId)->first();

            return response()->json([
                'message' => 'Student profile updated',
                'student' => [
                    'id' => $updatedUser->user_id,
                    'registration_number' => $updatedUser->registration_number,
                    'name' => $updatedUser->first_name.' '.$updatedUser->last_name,
                    'email' => $updatedUser->email,
                ],
            ]);
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('Student profile update failed', ['exception' => $e, 'userId' => $userId]);

            return response()->json([
                'message' => config('app.debug') ? $e->getMessage() : 'Failed to update student profile',
            ], 500);
        }
    }
}
