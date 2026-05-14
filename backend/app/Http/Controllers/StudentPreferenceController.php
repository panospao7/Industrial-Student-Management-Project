<?php

namespace App\Http\Controllers;

use App\Mail\GenericTemplateMail;
use App\Models\ActivityLog;
use App\Models\EmailTemplate;
use App\Models\Module;
use App\Models\ModuleType;
use App\Models\StudentModulePreference;
use App\Models\StudentTrackPreference;
use App\Models\Track;
use App\Models\TrackSelectionRule;
use App\Services\EnrollmentAutoTransitionService;
use App\Services\FormAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Validator;

class StudentPreferenceController extends Controller
{
    /**
     * Get all published tracks with student's current preferences
     * Returns tracks with core/optional modules and student's saved preferences (draft or submitted)
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        // Allow students and admin roles (STAFF, ADMIN, SUPER_ADMIN for preview mode)
        if (! $user || ! in_array($user->role, ['STUDENT', 'STAFF', 'ADMIN', 'SUPER_ADMIN'], true)) {
            return response()->json([
                'message' => 'Unauthorized. Student or Admin access required.',
            ], 403);
        }

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();

        // Trigger auto open/close so status is up-to-date when students visit
        EnrollmentAutoTransitionService::performAutoTransitions();

        // Fetch specific enrollment dates from system configuration
        $enrollmentStart = DB::table('system_configuration')->where('config_key', 'enrollment_start_date')->value('config_value');
        $enrollmentDeadline = DB::table('system_configuration')->where('config_key', 'enrollment_deadline')->value('config_value');

        // Use FormAccessService for per-student form openness (global + form_open_until override)
        $isOpen = FormAccessService::isFormOpenForUser($user->user_id);

        $selectionWindow = [
            'is_open' => $isOpen,
            'year_label' => $currentYear->year_label ?? null,
            'window_starts_at' => $enrollmentStart,
            'window_ends_at' => $enrollmentDeadline,
            'max_modules_per_student' => $currentYear->max_modules_per_student ?? null,
        ];

        // Build query for published tracks with filtering
        $query = Track::where('is_active', true)
            ->with(['coreModules', 'optionalModules', 'selectionRules']);

        // Filter by search term (track name or code)
        if ($request->has('search')) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search) {
                $q->where('track_name', 'like', "%{$search}%")
                    ->orWhere('track_code', 'like', "%{$search}%");
            });
        }

        // Sorting
        $sortBy = $request->input('sort_by', 'track_name'); // Default: track_name
        $sortOrder = $request->input('sort_order', 'asc'); // Default: asc

        // Validate sort_by field
        $allowedSortFields = ['track_name', 'track_code', 'created_at'];
        if (! in_array($sortBy, $allowedSortFields)) {
            $sortBy = 'track_name';
        }

        // Validate sort_order
        $sortOrder = strtolower($sortOrder) === 'desc' ? 'desc' : 'asc';

        $query->orderBy($sortBy, $sortOrder);

        $tracks = $query->get();

        // Get student's current preferences (draft first, then submitted)
        $studentTrackPrefs = StudentTrackPreference::where('user_id', $user->user_id)
            ->where('year_id', $currentYear->year_id)
            ->orderByRaw("CASE WHEN status = 'draft' THEN 0 ELSE 1 END")
            ->orderBy('submitted_at', 'desc')
            ->get()
            ->groupBy('status')
            ->map(function ($group) {
                return $group->keyBy('track_id');
            });

        $studentModulePrefs = StudentModulePreference::where('user_id', $user->user_id)
            ->where('year_id', $currentYear->year_id)
            ->orderByRaw("CASE WHEN status = 'draft' THEN 0 ELSE 1 END")
            ->orderBy('submitted_at', 'desc')
            ->get()
            ->groupBy(['status', 'track_id']);

        $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');

        $isPartialEnrollment = (bool) DB::table('intake_students')
            ->where('user_id', $user->user_id)
            ->where('year_id', $currentYear->year_id)
            ->value('is_partial_enrollment');

        // Build response with tracks and student preferences
        // Pre-fetch type IDs and common module IDs once (avoid N+1 inside loop)
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');
        $commonModuleIds = DB::table('track_modules')
            ->where('module_type_id', $commonTypeId)
            ->where('year_id', $currentYear->year_id)
            ->distinct()
            ->pluck('module_id')
            ->toArray();

        $tracksData = $tracks->map(function (Track $track) use ($studentTrackPrefs, $studentModulePrefs, $optionalTypeId, $commonModuleIds, $request, $currentYear, $isPartialEnrollment) {
            // Get core modules (only published AND for current year)
            /** @var \Illuminate\Database\Eloquent\Collection<int, Module> $coreModules */
            $coreModules = $track->coreModules()
                ->wherePivot('year_id', $currentYear->year_id)
                ->where('modules.is_active', true)
                ->get();

            $optionalModulesQuery = DB::table('track_modules')
                ->where('track_modules.track_id', $track->track_id)
                ->where('track_modules.year_id', $currentYear->year_id)
                ->where('track_modules.module_type_id', $optionalTypeId)
                ->where('track_modules.is_selectable', true) // Only show modules marked as available
                ->join('modules', 'track_modules.module_id', '=', 'modules.module_id')
                ->where('modules.is_active', true)
                ->when(! empty($commonModuleIds), function ($query) use ($commonModuleIds) {
                    return $query->whereNotIn('modules.module_id', $commonModuleIds);
                })
                ->select('modules.*', 'track_modules.display_order as pivot_display_order');

            // Filter optional modules by search term (if provided)
            if ($request->has('module_search')) {
                $moduleSearch = $request->input('module_search');
                $optionalModulesQuery->where(function ($q) use ($moduleSearch) {
                    $q->where('modules.module_name', 'like', "%{$moduleSearch}%")
                        ->orWhere('modules.module_code', 'like', "%{$moduleSearch}%");
                });
            }

            // Sort optional modules
            $moduleSortBy = $request->input('module_sort_by', 'module_name');
            $moduleSortOrder = $request->input('module_sort_order', 'asc');

            $allowedModuleSortFields = ['module_name', 'module_code', 'credits', 'semester'];
            if (! in_array($moduleSortBy, $allowedModuleSortFields)) {
                $moduleSortBy = 'module_name';
            }

            $moduleSortOrder = strtolower($moduleSortOrder) === 'desc' ? 'desc' : 'asc';

            // Sort optional modules (default to display_order, then by specified field)
            $optionalModulesQuery->orderBy('track_modules.display_order', 'asc')
                ->orderBy("modules.{$moduleSortBy}", $moduleSortOrder);

            // Get optional modules (DB query returns stdClass objects, which work fine for mapping)
            $optionalModules = $optionalModulesQuery->get();

            // Get selection rule for optional modules (current year only)
            $selectionRule = $track->selectionRules()
                ->where('year_id', $currentYear->year_id)
                ->where('selection_group', 1)
                ->first();
            $mandatoryCount = $selectionRule ? $selectionRule->min_required : 0;
            $totalOptional = $optionalModules->count();

            // Calculate effective extra count
            // Default: extra = mandatory (but cap at available)
            $extraCount = $mandatoryCount;
            $effectiveExtra = max(0, min($extraCount, $totalOptional - $mandatoryCount));
            $totalRequired = $mandatoryCount + $effectiveExtra;

            // Get student's preference for this track (prefer draft over submitted)
            $trackPref = $studentTrackPrefs->get('draft')?->get($track->track_id)
                ?? $studentTrackPrefs->get('submitted')?->get($track->track_id);

            /** @var \Illuminate\Support\Collection|null $modulePrefs */
            $modulePrefs = $studentModulePrefs->get('draft')?->get($track->track_id)
                ?? $studentModulePrefs->get('submitted')?->get($track->track_id);

            // For partial enrollment: only show core modules that student has in their preferences
            $coreModulesToReturn = $coreModules;
            if ($isPartialEnrollment && $trackPref && $modulePrefs) {
                $prefModuleIds = $modulePrefs->pluck('module_id')->toArray();
                $coreModulesToReturn = $coreModules->filter(fn ($m) => in_array($m->module_id, $prefModuleIds));
            }

            $studentPreference = null;
            if ($trackPref) {
                $modules = [];
                if ($modulePrefs) {
                    $modules = $modulePrefs->map(function ($pref) {
                        return [
                            'module_id' => $pref->module_id,
                            'category' => $pref->category,
                            'preference_rank' => $pref->preference_rank,
                        ];
                    })->sortBy('preference_rank')->values()->toArray();
                }

                $studentPreference = [
                    'track_rank' => $trackPref->preference_rank,
                    'modules' => $modules,
                    'status' => $trackPref->status,
                    'submitted_at' => $trackPref->submitted_at?->toISOString(),
                ];
            }

            return [
                'track_id' => $track->track_id,
                'track_name' => $track->track_name,
                'track_code' => $track->track_code,
                'description' => $track->description,
                'color_hex' => $track->color_hex,
                'is_active' => $track->is_active,
                'core_modules' => $coreModulesToReturn->map(function ($module) {
                    return [
                        'module_id' => $module->module_id,
                        'module_code' => $module->module_code,
                        'module_name' => $module->module_name,
                        'credits' => $module->credits,
                        'semester' => $module->semester,
                    ];
                }),
                'optional_modules' => $optionalModules->map(function ($module) {
                    return [
                        'module_id' => $module->module_id,
                        'module_code' => $module->module_code,
                        'module_name' => $module->module_name,
                        'credits' => $module->credits,
                        'semester' => $module->semester,
                        'min_capacity' => $module->min_capacity,
                    ];
                }),
                'optional_requirement' => [
                    'mandatory_count' => $mandatoryCount,
                    'extra_count' => $extraCount,
                    'total_available' => $totalOptional,
                    'effective_extra' => $effectiveExtra,
                    'total_required' => $totalRequired,
                ],
                'student_preference' => $studentPreference,
            ];
        });

        // Common modules (COMMON_ALL) - global, always shown, not counted in numerics
        $allCommonModules = collect();
        if ($commonTypeId) {
            $allCommonModules = Module::whereIn('module_id', function ($q) use ($commonTypeId, $currentYear) {
                $q->select('module_id')
                    ->from('track_modules')
                    ->where('module_type_id', $commonTypeId)
                    ->where('year_id', $currentYear->year_id);
            })->where('is_active', true)->get();
        }
        $commonModulesToReturn = $allCommonModules;
        if ($isPartialEnrollment && $studentTrackPrefs->isNotEmpty()) {
            $prefModuleIds = $studentModulePrefs->flatten(2)->pluck('module_id')->unique()->toArray();
            $commonModuleIds = $allCommonModules->pluck('module_id')->toArray();
            $studentCommonIds = array_intersect($prefModuleIds, $commonModuleIds);
            $commonModulesToReturn = $allCommonModules->filter(fn ($m) => in_array($m->module_id, $studentCommonIds));
        }
        $commonModulesFormatted = $commonModulesToReturn->map(fn ($m) => [
            'module_id' => $m->module_id,
            'module_code' => $m->module_code,
            'module_name' => $m->module_name,
            'credits' => $m->credits,
            'semester' => $m->semester,
        ]);

        return response()->json([
            'data' => $tracksData,
            'common_modules' => $commonModulesFormatted->values(),
            'meta' => [
                'selection_window' => $selectionWindow,
                'is_partial_enrollment' => $isPartialEnrollment,
            ],
        ]);
    }

    /**
     * Save student preferences (draft or submit)
     * Payload structure:
     * {
     *   "status": "draft" | "submitted",
     *   "track_preferences": [
     *     { "track_id": 1, "preference_rank": 1 },
     *     { "track_id": 5, "preference_rank": 2 }
     *   ],
     *   "module_preferences": [
     *     {
     *       "track_id": 1,
     *       "modules": [
     *         { "module_id": 10, "category": "mandatory", "preference_rank": 1 },
     *         { "module_id": 11, "category": "mandatory", "preference_rank": 2 },
     *         { "module_id": 12, "category": "extra", "preference_rank": 3 }
     *       ]
     *     }
     *   ]
     * }
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user || $user->role !== 'STUDENT') {
            return response()->json([
                'message' => 'Unauthorized. Student access required.',
            ], 403);
        }

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        if (! $currentYear) {
            return response()->json([
                'message' => 'No active academic year found.',
            ], 404);
        }

        if (! FormAccessService::isFormOpenForUser($user->user_id)) {
            return response()->json([
                'message' => 'Student selection window is currently closed. You cannot save or submit preferences at this time.',
            ], 403);
        }

        $validator = Validator::make($request->all(), [
            'status' => 'required|in:draft,submitted',
            'track_preferences' => 'required|array',
            'track_preferences.*.track_id' => 'required|integer|exists:tracks,track_id',
            'track_preferences.*.preference_rank' => 'required|integer|min:1',
            'module_preferences' => 'required|array',
            'module_preferences.*.track_id' => 'required|integer|exists:tracks,track_id',
            'module_preferences.*.modules' => 'present|array', // Use 'present' instead of 'required' to allow empty arrays
            // Validate nested module items only if modules array is not empty
            // Using 'nullable' allows empty arrays to pass, and we validate items in business logic
            'module_preferences.*.modules.*.module_id' => 'nullable|integer|exists:modules,module_id',
            'module_preferences.*.modules.*.category' => 'nullable|in:mandatory,extra',
            'module_preferences.*.modules.*.preference_rank' => 'nullable|integer|min:1',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $data = $validator->validated();
        $status = $data['status'];
        $isSubmit = $status === 'submitted';

        DB::beginTransaction();
        try {
            // Validate track preferences
            $trackPrefs = $data['track_preferences'];
            $trackIds = array_column($trackPrefs, 'track_id');
            $ranks = array_column($trackPrefs, 'preference_rank');

            // Check for duplicates
            if (count($trackIds) !== count(array_unique($trackIds))) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Validation failed',
                    'errors' => ['track_preferences' => 'Duplicate track IDs found'],
                ], 422);
            }

            if (count($ranks) !== count(array_unique($ranks))) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Validation failed',
                    'errors' => ['track_preferences' => 'Duplicate preference ranks found'],
                ], 422);
            }

            // Validate tracks are published
            $publishedTrackIds = Track::where('is_active', true)
                ->whereIn('track_id', $trackIds)
                ->pluck('track_id')
                ->toArray();

            if (count($publishedTrackIds) !== count($trackIds)) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Validation failed',
                    'errors' => ['track_preferences' => 'One or more tracks are not published'],
                ], 422);
            }

            // If submitting, require at least 2 tracks
            if ($isSubmit && count($trackPrefs) < 2) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Validation failed',
                    'errors' => ['track_preferences' => 'At least 2 track preferences are required for submission'],
                ], 422);
            }

            // Validate module preferences for each track
            $modulePrefsByTrack = collect($data['module_preferences'])->keyBy('track_id');

            // If submitting, ensure ALL selected tracks have module preferences
            if ($isSubmit) {
                $tracksWithModules = $modulePrefsByTrack->keys()->toArray();
                $selectedTrackIds = array_column($trackPrefs, 'track_id');
                $missingTracks = array_diff($selectedTrackIds, $tracksWithModules);

                if (! empty($missingTracks)) {
                    DB::rollBack();
                    $missingTrackNames = Track::whereIn('track_id', $missingTracks)
                        ->pluck('track_name')
                        ->toArray();

                    return response()->json([
                        'message' => 'Validation failed',
                        'errors' => ['module_preferences' => 'Module preferences are required for all selected tracks: '.implode(', ', $missingTrackNames)],
                    ], 422);
                }
            }
            $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');

            foreach ($trackPrefs as $trackPref) {
                $trackId = $trackPref['track_id'];
                $track = Track::find($trackId);

                // Get optional modules for this track (excluding COMMON_ALL and drafts)
                $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

                // First, get all modules marked as COMMON_ALL for current year
                $commonModuleIds = DB::table('track_modules')
                    ->where('module_type_id', $commonTypeId)
                    ->where('year_id', $currentYear->year_id)
                    ->distinct()
                    ->pluck('module_id')
                    ->toArray();

                // Then get optional modules for this track for current year, excluding COMMON_ALL modules
                $optionalModules = DB::table('track_modules')
                    ->where('track_id', $trackId)
                    ->where('year_id', $currentYear->year_id)
                    ->where('module_type_id', $optionalTypeId)
                    ->join('modules', 'track_modules.module_id', '=', 'modules.module_id')
                    ->where('track_modules.is_selectable', true) // Only allow selectable modules
                    ->where('modules.is_active', true)
                    ->when(! empty($commonModuleIds), function ($query) use ($commonModuleIds) {
                        return $query->whereNotIn('modules.module_id', $commonModuleIds);
                    })
                    ->pluck('modules.module_id')
                    ->toArray();

                $totalOptional = count($optionalModules);

                // Get selection rule for current year
                $selectionRule = TrackSelectionRule::where('track_id', $trackId)
                    ->where('year_id', $currentYear->year_id)
                    ->where('selection_group', 1)
                    ->first();

                $mandatoryCount = $selectionRule ? $selectionRule->min_required : 0;

                if ($mandatoryCount > 0 && $totalOptional > 0) {
                    // Calculate effective extra (default: extra = mandatory, capped at available)
                    $extraCount = $mandatoryCount;
                    $effectiveExtra = max(0, min($extraCount, $totalOptional - $mandatoryCount));
                    $totalRequired = $mandatoryCount + $effectiveExtra;

                    $trackModulePrefs = $modulePrefsByTrack->get($trackId);

                    if (! $trackModulePrefs || empty($trackModulePrefs['modules'])) {
                        if ($isSubmit) {
                            DB::rollBack();

                            return response()->json([
                                'message' => 'Validation failed',
                                'errors' => ["module_preferences.{$trackId}" => "Track '{$track->track_name}' requires {$totalRequired} optional module selections"],
                            ], 422);
                        }

                        continue; // Draft can be incomplete
                    }

                    $modules = $trackModulePrefs['modules'];
                    $moduleIds = array_column($modules, 'module_id');
                    $moduleRanks = array_column($modules, 'preference_rank');

                    // Validate no duplicate modules
                    if (count($moduleIds) !== count(array_unique($moduleIds))) {
                        DB::rollBack();

                        return response()->json([
                            'message' => 'Validation failed',
                            'errors' => ["module_preferences.{$trackId}" => 'Duplicate module IDs found'],
                        ], 422);
                    }

                    // Validate no duplicate ranks
                    if (count($moduleRanks) !== count(array_unique($moduleRanks))) {
                        DB::rollBack();

                        return response()->json([
                            'message' => 'Validation failed',
                            'errors' => ["module_preferences.{$trackId}" => 'Duplicate preference ranks found'],
                        ], 422);
                    }

                    // Validate modules are optional and available for this track
                    $invalidModules = array_diff($moduleIds, $optionalModules);
                    if (! empty($invalidModules)) {
                        DB::rollBack();

                        return response()->json([
                            'message' => 'Validation failed',
                            'errors' => ["module_preferences.{$trackId}" => 'One or more modules are not available as optional for this track'],
                        ], 422);
                    }

                    // If submitting, validate counts
                    if ($isSubmit) {
                        if (count($modules) < $totalRequired) {
                            DB::rollBack();

                            return response()->json([
                                'message' => 'Validation failed',
                                'errors' => ["module_preferences.{$trackId}" => "Track requires {$totalRequired} optional modules ({$mandatoryCount} mandatory + {$effectiveExtra} extra), but only ".count($modules).' provided'],
                            ], 422);
                        }

                        // Validate mandatory vs extra categorization
                        $mandatoryModules = collect($modules)->where('category', 'mandatory')->count();
                        $extraModules = collect($modules)->where('category', 'extra')->count();

                        if ($mandatoryModules < $mandatoryCount) {
                            DB::rollBack();

                            return response()->json([
                                'message' => 'Validation failed',
                                'errors' => ["module_preferences.{$trackId}" => "At least {$mandatoryCount} modules must be marked as 'mandatory'"],
                            ], 422);
                        }

                        if ($extraModules < $effectiveExtra) {
                            DB::rollBack();

                            return response()->json([
                                'message' => 'Validation failed',
                                'errors' => ["module_preferences.{$trackId}" => "At least {$effectiveExtra} modules must be marked as 'extra'"],
                            ], 422);
                        }
                    }
                }
            }

            // Delete all existing preferences for this user/year
            // - Saving draft = edit/revert: removes any submitted state until they explicitly resubmit
            // - Saving submitted = replace everything with final submission
            StudentTrackPreference::where('user_id', $user->user_id)
                ->where('year_id', $currentYear->year_id)
                ->delete();

            StudentModulePreference::where('user_id', $user->user_id)
                ->where('year_id', $currentYear->year_id)
                ->delete();

            $submittedAt = $isSubmit ? now() : null;

            // Insert track preferences
            foreach ($trackPrefs as $trackPref) {
                StudentTrackPreference::create([
                    'user_id' => $user->user_id,
                    'track_id' => $trackPref['track_id'],
                    'preference_rank' => $trackPref['preference_rank'],
                    'year_id' => $currentYear->year_id,
                    'status' => $status,
                    'submitted_at' => $submittedAt,
                ]);
            }

            // Insert module preferences
            foreach ($data['module_preferences'] as $trackModulePref) {
                $trackId = $trackModulePref['track_id'];
                foreach ($trackModulePref['modules'] as $modulePref) {
                    StudentModulePreference::create([
                        'user_id' => $user->user_id,
                        'track_id' => $trackId,
                        'module_id' => $modulePref['module_id'],
                        'preference_rank' => $modulePref['preference_rank'],
                        'category' => $modulePref['category'],
                        'year_id' => $currentYear->year_id,
                        'status' => $status,
                        'submitted_at' => $submittedAt,
                    ]);
                }
            }

            DB::commit();

            $action = $isSubmit ? 'preferences_submitted' : 'preferences_draft_saved';
            $description = $isSubmit
                ? 'Submitted track and module preferences'
                : 'Saved draft of track and module preferences';
            ActivityLog::log('student', $user->user_id, $action, $description, [
                'year_id' => $currentYear->year_id,
                'year_label' => $currentYear->year_label ?? null,
            ], $user->user_id);

            // Send receipt email after successful submission
            if ($isSubmit) {
                $this->sendSubmissionReceipt($user, $trackPrefs, $data['module_preferences'], $submittedAt);
            }

            return response()->json([
                'message' => $isSubmit ? 'Preferences submitted successfully' : 'Preferences saved as draft',
                'status' => $status,
                'submitted_at' => $submittedAt?->toISOString(),
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json([
                'message' => 'Failed to save preferences.',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    /**
     * Delete (withdraw) student's own preferences for the current year
     */
    public function destroy(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user || ! in_array($user->role, ['STUDENT', 'STAFF', 'ADMIN', 'SUPER_ADMIN'], true)) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        if (! $currentYear) {
            return response()->json(['message' => 'No active academic year.'], 400);
        }

        if (! FormAccessService::isFormOpenForUser($user->user_id)) {
            return response()->json([
                'message' => 'Student selection window is currently closed. You cannot withdraw preferences at this time.',
            ], 403);
        }

        $hadSubmitted = StudentTrackPreference::where('user_id', $user->user_id)
            ->where('year_id', $currentYear->year_id)
            ->where('status', 'submitted')
            ->exists();

        StudentTrackPreference::where('user_id', $user->user_id)
            ->where('year_id', $currentYear->year_id)
            ->delete();

        StudentModulePreference::where('user_id', $user->user_id)
            ->where('year_id', $currentYear->year_id)
            ->delete();

        ActivityLog::log('student', $user->user_id, 'preferences_withdrawn',
            $hadSubmitted ? 'Withdrew submitted preferences' : 'Cleared draft preferences',
            ['year_id' => $currentYear->year_id], $user->user_id);

        return response()->json(['message' => 'Preferences withdrawn successfully.'], 200);
    }

    /**
     * Send submission receipt email to student
     */
    private function sendSubmissionReceipt($user, array $trackPrefs, array $modulePrefs, $submittedAt): void
    {
        try {
            $template = EmailTemplate::getByKey('submission_receipt');
            if (! $template || ! $template->is_active) {
                return;
            }

            $summary = $this->buildSelectionSummaryHtml($trackPrefs, $modulePrefs);
            $studentName = $user->name ?? ($user->first_name.' '.$user->last_name);

            $rendered = $template->render([
                'student_name' => $studentName,
                'submission_date' => $submittedAt->format('d M Y, H:i'),
                'selection_summary' => $summary,
            ]);

            Mail::to($user->email)->send(new GenericTemplateMail(
                $rendered['subject'],
                $rendered['body'],
                $studentName,
                $user->email,
                'submission_receipt'
            ));
        } catch (\Exception $e) {
            Log::warning('Failed to send submission receipt: '.$e->getMessage());
        }
    }

    /**
     * Build HTML summary of track and module selections
     */
    private function buildSelectionSummaryHtml(array $trackPrefs, array $modulePrefs): string
    {
        $trackIds = array_column($trackPrefs, 'track_id');
        $tracks = Track::whereIn('track_id', $trackIds)->pluck('track_name', 'track_id');

        $modulePrefsByTrack = collect($modulePrefs)->keyBy('track_id');

        $html = '<ul>';
        foreach ($trackPrefs as $tp) {
            $trackName = $tracks[$tp['track_id']] ?? 'Unknown Track';
            $rank = $tp['preference_rank'] == 1 ? 'Primary' : 'Secondary';

            $html .= "<li><strong>{$rank} Choice:</strong> {$trackName}";

            // Add modules for this track
            $trackModules = $modulePrefsByTrack[$tp['track_id']]['modules'] ?? [];
            if (! empty($trackModules)) {
                $moduleIds = array_column($trackModules, 'module_id');
                $moduleNames = Module::whereIn('module_id', $moduleIds)
                    ->pluck('module_name')
                    ->toArray();

                if (! empty($moduleNames)) {
                    $html .= '<ul>';
                    foreach ($moduleNames as $name) {
                        $html .= "<li>{$name}</li>";
                    }
                    $html .= '</ul>';
                }
            }
            $html .= '</li>';
        }
        $html .= '</ul>';

        return $html;
    }
}
