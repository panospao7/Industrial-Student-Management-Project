<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreModuleRequest;
use App\Http\Requests\UpdateModuleRequest;
use App\Models\AcademicYear;
use App\Models\ActivityLog;
use App\Models\Module;
use App\Models\ModuleType;
use App\Models\Track;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ModuleController extends Controller
{
    /**
     * Get all modules, optionally excluding COMMON_ALL modules
     * Used for track management to show available modules for assignment
     */
    public function index(Request $request): JsonResponse
    {
        $excludeCommon = $request->boolean('excludeCommon', false);
        $status = $request->input('status', 'published'); // 'all', 'published', or 'draft'

        $query = Module::query();

        // Filter by status if not 'all'
        if ($status === 'published') {
            $query->where('is_active', true);
        } elseif ($status === 'draft') {
            $query->where('is_active', false);
        }
        // If status is 'all', don't filter by is_active

        if ($excludeCommon) {
            $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');

            if (is_null($commonTypeId)) {
                return response()->json([
                    'message' => 'COMMON_ALL module type not found. Please ensure module types are configured.',
                    'error' => 'Missing module type',
                ], 500);
            }

            if ($commonTypeId) {
                $activeYearId = AcademicYear::where('is_current', true)->value('year_id');
                $commonModuleIds = DB::table('track_modules')
                    ->where('module_type_id', $commonTypeId)
                    ->when($activeYearId, fn ($q) => $q->where('year_id', $activeYearId))
                    ->distinct()
                    ->pluck('module_id')
                    ->toArray();

                if (! empty($commonModuleIds)) {
                    $query->whereNotIn('module_id', $commonModuleIds);
                }
            }
        }

        $activeYearId = AcademicYear::where('is_current', true)->value('year_id');

        $modules = $query->with([
            'trackModules' => function ($q) use ($activeYearId) {
                $q->select('track_module_id', 'track_id', 'module_id', 'module_type_id', 'year_id');
                if ($activeYearId) {
                    $q->where('year_id', $activeYearId);
                }
            },
        ])->orderBy('module_name')->get();

        // Pre-load all data needed to avoid N+1 queries
        $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');

        // Single query: get all track IDs
        $allTrackIds = Track::pluck('track_id')->toArray();

        $modules = $modules->map(function ($module) use ($commonTypeId, $allTrackIds) {
            $moduleArray = $module->toArray();

            $trackAssignments = $module->trackModules;

            // Check if module is COMMON_ALL
            $isCommonAll = $trackAssignments->where('module_type_id', $commonTypeId)->isNotEmpty();

            // Get assigned track IDs (excluding COMMON_ALL type)
            $assignedTrackIds = $trackAssignments
                ->where('module_type_id', '!=', $commonTypeId)
                ->pluck('track_id')
                ->toArray();

            $hasAllTracks = ! empty($assignedTrackIds) &&
                           count($assignedTrackIds) === count($allTrackIds) &&
                           empty(array_diff($allTrackIds, $assignedTrackIds));

            $moduleArray['is_common_all'] = $isCommonAll;
            $moduleArray['assigned_track_ids'] = $assignedTrackIds;
            $moduleArray['has_all_tracks'] = $hasAllTracks;

            return $moduleArray;
        });

        return response()->json(['data' => $modules]);
    }

    /**
     * Get modules for a specific track
     */
    public function getTrackModules(Track $track): JsonResponse
    {
        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

        if (is_null($coreTypeId) || is_null($optionalTypeId)) {
            return response()->json([
                'message' => 'Module types not configured. Please ensure CORE and OPTIONAL types exist in the database.',
                'error' => 'Missing module types',
            ], 500);
        }

        $yearId = request()->query('year_id') ?? AcademicYear::where('is_current', true)->value('year_id');
        if (! $yearId) {
            return response()->json(['message' => 'No active academic year'], 400);
        }

        $coreModules = $track->modules()
            ->wherePivot('year_id', $yearId)
            ->wherePivot('module_type_id', $coreTypeId)
            ->orderBy('pivot_display_order')
            ->get();

        $optionalModules = $track->modules()
            ->wherePivot('year_id', $yearId)
            ->wherePivot('module_type_id', $optionalTypeId)
            ->orderBy('pivot_display_order')
            ->get();

        return response()->json([
            'data' => [
                'core_modules' => $coreModules,
                'optional_modules' => $optionalModules,
            ],
        ]);
    }

    /**
     * Get a single module by ID.
     */
    public function show($moduleId): JsonResponse
    {
        $module = Module::find($moduleId);

        if (! $module) {
            return response()->json(['message' => 'Module not found'], 404);
        }

        return response()->json($module);
    }

    public function store(StoreModuleRequest $request): JsonResponse
    {
        $validated = $request->validated();

        try {
            // Pre-validate module type availability before starting transaction
            $trackIds = $validated['trackIds'] ?? [];
            $isCommonAll = $validated['isCommonAll'] ?? false;

            if ($isCommonAll) {
                $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');
                if (! $commonTypeId) {
                    return response()->json([
                        'message' => 'COMMON_ALL module type not found. Please ensure module types are configured.',
                        'error' => 'Missing module type',
                    ], 500);
                }
            } elseif (! empty($trackIds)) {
                $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
                $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

                if (is_null($coreTypeId) || is_null($optionalTypeId)) {
                    return response()->json([
                        'message' => 'Module types not configured. Please ensure CORE and OPTIONAL types exist in the database.',
                        'error' => 'Missing module types',
                    ], 500);
                }
            }

            $module = DB::transaction(function () use ($validated, $trackIds, $isCommonAll) {
                $module = Module::create([
                    'module_code' => $validated['module_code'],
                    'module_name' => $validated['module_name'],
                    'description' => $validated['description'] ?? null,
                    'credits' => $validated['credits'] ?? 15,
                    'min_capacity' => $validated['min_capacity'] ?? 0,
                    'semester' => $validated['semester'] ?? 'FLEXIBLE',
                    'is_active' => $validated['is_active'] ?? false,
                ]);

                $activeYearId = AcademicYear::where('is_current', true)->value('year_id');

                if ($isCommonAll) {
                    $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');
                    $allTrackIds = Track::pluck('track_id')->toArray();
                    foreach ($allTrackIds as $trackId) {
                        DB::table('track_modules')->insert([
                            'track_id' => $trackId,
                            'module_id' => $module->module_id,
                            'module_type_id' => $commonTypeId,
                            'year_id' => $activeYearId,
                        ]);
                    }
                } elseif (! empty($trackIds)) {
                    $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');
                    foreach ($trackIds as $trackId) {
                        DB::table('track_modules')->insert([
                            'track_id' => $trackId,
                            'module_id' => $module->module_id,
                            'module_type_id' => $optionalTypeId,
                            'year_id' => $activeYearId,
                        ]);
                    }
                }

                return $module;
            });

            // Log activity
            $user = auth()->user();
            $performedBy = $user ? $user->user_id : null;
            ActivityLog::log('module', (string) $module->module_id, 'created', "Module '{$module->module_name}' created", [
                'module_code' => $module->module_code,
                'credits' => $module->credits,
                'is_active' => $module->is_active,
                'semester' => $module->semester,
                'is_common_all' => $isCommonAll,
                'assigned_tracks' => $isCommonAll ? 'all' : $trackIds,
            ], $performedBy);

            return response()->json([
                'message' => 'Module created successfully',
                'data' => $module,
            ], 201);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Module create error with common_all: '.$e->getMessage(), ['trace' => $e->getTraceAsString()]);

            return response()->json([
                'message' => 'Failed to create module.',
                'error' => config('app.debug') ? $e->getMessage() : null,
                'trace' => config('app.debug') ? $e->getTraceAsString() : null,
            ], 500);
        }
    }

    public function update(UpdateModuleRequest $request, $moduleId): JsonResponse
    {
        $module = Module::find($moduleId);

        if (! $module) {
            return response()->json([
                'message' => 'Module not found',
            ], 404);
        }

        $validated = $request->validated();

        try {
            // Store old values for activity log
            $oldValues = [
                'module_name' => $module->module_name,
                'module_code' => $module->module_code,
                'is_active' => $module->is_active,
            ];

            $trackIds = $validated['trackIds'] ?? [];
            $isCommonAll = $validated['isCommonAll'] ?? false;

            DB::transaction(function () use ($module, $validated, $trackIds, $isCommonAll) {
                $module->update([
                    'module_code' => $validated['module_code'],
                    'module_name' => $validated['module_name'],
                    'credits' => $validated['credits'] ?? $module->credits,
                    'min_capacity' => $validated['min_capacity'] ?? $module->min_capacity,
                    'description' => $validated['description'] ?? $module->description,
                    'is_active' => $validated['is_active'] ?? $module->is_active,
                    'semester' => $validated['semester'] ?? $module->semester,
                ]);

                // Handle track assignments if provided
                $activeYearId = AcademicYear::where('is_current', true)->value('year_id');

                if ($isCommonAll) {
                    $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');
                    if (! $commonTypeId) {
                        throw new \RuntimeException('COMMON_ALL module type not found.');
                    }

                    // Remove existing track assignments for current year only
                    DB::table('track_modules')
                        ->where('module_id', $module->module_id)
                        ->where('year_id', $activeYearId)
                        ->delete();

                    $allTrackIds = Track::pluck('track_id')->toArray();
                    foreach ($allTrackIds as $trackId) {
                        DB::table('track_modules')->insert([
                            'track_id' => $trackId,
                            'module_id' => $module->module_id,
                            'module_type_id' => $commonTypeId,
                            'year_id' => $activeYearId,
                        ]);
                    }
                } elseif (! empty($trackIds)) {
                    $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
                    $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

                    if (is_null($coreTypeId) || is_null($optionalTypeId)) {
                        throw new \RuntimeException('Module types not configured.');
                    }

                    // Preserve existing module_type_id per (track_id) before deletion
                    $existingTypes = DB::table('track_modules')
                        ->where('module_id', $module->module_id)
                        ->where('year_id', $activeYearId)
                        ->pluck('module_type_id', 'track_id')
                        ->toArray();

                    // Remove existing track assignments for current year only
                    DB::table('track_modules')
                        ->where('module_id', $module->module_id)
                        ->where('year_id', $activeYearId)
                        ->delete();

                    foreach ($trackIds as $trackId) {
                        // Use existing type if available; only default to OPTIONAL for new assignments
                        $moduleTypeId = $existingTypes[$trackId] ?? $optionalTypeId;
                        DB::table('track_modules')->insert([
                            'track_id' => $trackId,
                            'module_id' => $module->module_id,
                            'module_type_id' => $moduleTypeId,
                            'year_id' => $activeYearId,
                        ]);
                    }
                }
            });

            $module->refresh();

            // Detect if status changed
            $statusChanged = $oldValues['is_active'] !== ($validated['is_active'] ?? $module->is_active);
            $action = $statusChanged ? (($validated['is_active'] ?? $module->is_active) ? 'published' : 'unpublished') : 'updated';

            // Log activity
            $user = auth()->user();
            $performedBy = $user ? $user->user_id : null;
            $description = $statusChanged
                ? (($validated['is_active'] ?? $module->is_active) ? "Module '{$module->module_name}' published" : "Module '{$module->module_name}' unpublished")
                : "Module '{$module->module_name}' updated";

            ActivityLog::log('module', (string) $module->module_id, $action, $description, [
                'old_values' => $oldValues,
                'new_values' => [
                    'module_name' => $module->module_name,
                    'module_code' => $module->module_code,
                    'is_active' => $module->is_active,
                    'semester' => $module->semester,
                ],
                'is_common_all' => $isCommonAll,
                'assigned_tracks' => $isCommonAll ? 'all' : $trackIds,
            ], $performedBy);

            return response()->json([
                'message' => 'Module updated successfully',
                'data' => $module,
            ]);
        } catch (\RuntimeException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'error' => 'Missing module type',
            ], 500);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Module update error with common_all: '.$e->getMessage(), ['trace' => $e->getTraceAsString()]);

            return response()->json([
                'message' => 'Failed to update module.',
                'error' => config('app.debug') ? $e->getMessage() : null,
                'trace' => config('app.debug') ? $e->getTraceAsString() : null,
            ], 500);
        }
    }

    public function destroy(Module $module): JsonResponse
    {
        $activeYearId = AcademicYear::where('is_current', true)->value('year_id');
        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

        if (is_null($coreTypeId) || is_null($optionalTypeId)) {
            return response()->json([
                'message' => 'Module types not configured. Please ensure CORE and OPTIONAL types exist in the database.',
                'error' => 'Missing module types',
            ], 500);
        }

        $affectedTrackModules = DB::table('track_modules')
            ->where('module_id', $module->module_id)
            ->where('year_id', $activeYearId)
            ->select('track_id', 'module_type_id')
            ->get();

        $affectedTrackIds = $affectedTrackModules->pluck('track_id')->unique()->values();

        $formStatus = DB::table('system_configuration')
            ->where('config_key', 'enrollment_status')
            ->value('config_value') ?? 'closed';

        $isFormOpen = $formStatus === 'open';

        $activeTracks = [];
        if ($affectedTrackIds->isNotEmpty()) {
            $activeTracks = Track::whereIn('track_id', $affectedTrackIds)
                ->where('is_active', true)
                ->pluck('track_name')
                ->toArray();
        }

        $affectedStudentsCount = 0;
        if ($activeYearId) {
            $affectedStudentsCount = DB::table('student_module_preferences')
                ->where('module_id', $module->module_id)
                ->where('year_id', $activeYearId)
                ->distinct('user_id')
                ->count('user_id');
        }

        $request = request();
        $confirmed = $request->input('confirm', false);

        $needsConfirmation = ($isFormOpen && ! empty($activeTracks)) || $affectedStudentsCount > 0;

        if ($needsConfirmation && ! $confirmed) {
            $warnings = [];
            if ($isFormOpen && ! empty($activeTracks)) {
                $warnings[] = 'The enrollment form is currently OPEN and this module belongs to active track(s): '.implode(', ', $activeTracks).'.';
            }
            if ($affectedStudentsCount > 0) {
                $warnings[] = "{$affectedStudentsCount} student(s) have already selected this module for the current academic year.";
            }

            return response()->json([
                'warning' => true,
                'requires_confirmation' => true,
                'message' => "Module '{$module->module_name}' requires confirmation before deletion.",
                'warnings' => $warnings,
                'module_name' => $module->module_name,
                'affected_tracks' => $activeTracks,
                'is_form_open' => $isFormOpen,
                'affected_students_count' => $affectedStudentsCount,
            ], 200);
        }

        $demotedTracks = [];

        // Store module info for activity log before deletion
        $moduleInfo = [
            'module_id' => $module->module_id,
            'module_name' => $module->module_name,
            'module_code' => $module->module_code,
        ];

        DB::transaction(function () use ($module, $affectedTrackModules, $affectedTrackIds, $coreTypeId, $optionalTypeId, $activeYearId, &$demotedTracks) {
            if ($affectedTrackModules->isNotEmpty()) {
                DB::table('track_modules')
                    ->where('module_id', $module->module_id)
                    ->where('year_id', $activeYearId)
                    ->delete();

                foreach ($affectedTrackIds as $trackId) {
                    $track = Track::where('track_id', $trackId)->lockForUpdate()->first();

                    if (! $track) {
                        continue;
                    }

                    $wasActive = $track->is_active;

                    $coreCount = DB::table('track_modules')
                        ->where('track_id', $trackId)
                        ->where('year_id', $activeYearId)
                        ->where('module_type_id', $coreTypeId)
                        ->count();

                    $optionalModules = DB::table('track_modules')
                        ->where('track_id', $trackId)
                        ->where('year_id', $activeYearId)
                        ->where('module_type_id', $optionalTypeId)
                        ->orderBy('display_order')
                        ->pluck('module_id');

                    // Demote track if it was active (published) since admin must review changes
                    if ($wasActive) {
                        $track->is_active = false;
                    }

                    // Ensure publish rule (at least one core module)
                    if ($track->is_active && $coreCount === 0) {
                        $track->is_active = false;
                    }

                    if ($wasActive && ! $track->is_active) {
                        $demotedTracks[] = [
                            'track_id' => $track->track_id,
                            'track_name' => $track->track_name,
                        ];
                    }

                    $track->save();
                }
            }

            $module->delete();
        });

        // Log activity
        $user = auth()->user();
        $performedBy = $user ? $user->user_id : null;
        ActivityLog::log('module', (string) $moduleInfo['module_id'], 'deleted', "Module '{$moduleInfo['module_name']}' deleted", [
            'module_code' => $moduleInfo['module_code'],
            'affected_tracks' => $affectedTrackIds,
            'demoted_tracks' => $demotedTracks,
        ], $performedBy);

        return response()->json([
            'message' => 'Module deleted successfully',
            'affected_tracks' => $affectedTrackIds,
            'demoted_tracks' => $demotedTracks,
        ]);
    }

    /**
     * List soft-deleted (archived) modules.
     */
    public function archived(): JsonResponse
    {
        $modules = Module::onlyTrashed()
            ->select('module_id', 'module_code', 'module_name', 'credits', 'semester', 'deleted_at')
            ->orderBy('deleted_at', 'desc')
            ->get();

        return response()->json(['data' => $modules]);
    }

    /**
     * Restore a soft-deleted module.
     */
    public function restore($id): JsonResponse
    {
        $module = Module::onlyTrashed()->where('module_id', $id)->first();

        if (! $module) {
            return response()->json(['message' => 'Archived module not found'], 404);
        }

        $module->restore();

        $user = auth()->user();
        ActivityLog::log('module', (string) $module->module_id, 'restored', "Module '{$module->module_name}' restored from archive", [
            'module_code' => $module->module_code,
        ], $user ? $user->user_id : null);

        return response()->json(['message' => 'Module restored successfully', 'data' => $module]);
    }

    /**
     * Get activity logs for a module
     */
    public function getActivityLogs(Request $request, $moduleId): JsonResponse
    {
        $logs = ActivityLog::where('loggable_type', 'module')
            ->where('loggable_id', (string) $moduleId)
            ->with('performer:user_id,first_name,last_name,email')
            ->orderBy('created_at', 'desc')
            ->limit(100)
            ->get();

        return response()->json(['data' => $logs]);
    }
}
