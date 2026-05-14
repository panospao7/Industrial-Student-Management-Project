<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreTrackRequest;
use App\Http\Requests\UpdateTrackRequest;
use App\Models\ActivityLog;
use App\Models\Module;
use App\Models\ModuleType;
use App\Models\Track;
use App\Models\TrackSelectionRule;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TrackController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        // Get requested year or default to current
        $yearId = $request->input('year_id');
        if (! $yearId) {
            $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        }

        // Get module type IDs with null checks
        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

        if (is_null($coreTypeId) || is_null($optionalTypeId)) {
            return response()->json([
                'message' => 'Module types not configured. Please ensure CORE and OPTIONAL types exist in the database.',
                'error' => 'Missing module types',
            ], 500);
        }

        // Build query with filtering
        $query = Track::with(['modules' => function ($q) use ($yearId) {
            $q->wherePivot('year_id', $yearId)
                ->withPivot(['module_type_id', 'display_order', 'year_id']); // Select pivot fields
        }, 'selectionRules' => function ($q) use ($yearId) {
            $q->where('year_id', $yearId);
        }]);

        // Filter by status (is_active)
        if ($request->has('status')) {
            $status = $request->input('status');
            if ($status === 'active' || $status === 'published') {
                $query->where('is_active', true);
            } elseif ($status === 'draft' || $status === 'inactive') {
                $query->where('is_active', false);
            }
        }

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
        $allowedSortFields = ['track_name', 'track_code', 'created_at', 'is_active'];
        if (! in_array($sortBy, $allowedSortFields)) {
            $sortBy = 'track_name';
        }

        // Validate sort_order
        $sortOrder = strtolower($sortOrder) === 'desc' ? 'desc' : 'asc';

        $query->orderBy($sortBy, $sortOrder);

        $tracks = $query->get();

        // Transform to include core/optional modules separately
        $tracks = $tracks->map(function ($track) use ($coreTypeId, $optionalTypeId, $yearId) {
            // Use loaded relationship to avoid N+1 queries
            $coreModules = $track->modules->filter(function ($module) use ($coreTypeId, $yearId) {
                return $module->pivot->year_id == $yearId &&
                       $module->pivot->module_type_id == $coreTypeId;
            })->values();

            $optionalModules = $track->modules->filter(function ($module) use ($optionalTypeId, $yearId) {
                return $module->pivot->year_id == $yearId &&
                       $module->pivot->module_type_id == $optionalTypeId;
            })->values();

            return [
                'track_id' => $track->track_id,
                'track_name' => $track->track_name,
                'track_code' => $track->track_code,
                'description' => $track->description,
                'color_hex' => $track->color_hex,
                'is_active' => $track->is_active,
                'is_general' => $track->is_general,
                'min_students' => $track->min_students ?? 5,
                'created_at' => $track->created_at,
                'core_modules' => $coreModules,
                'optional_modules' => $optionalModules,
                'selection_rules' => $track->selectionRules,
            ];
        });

        return response()->json(['data' => $tracks]);
    }

    public function show(Request $request, Track $track): JsonResponse
    {
        // Get requested year or default to current
        $yearId = $request->input('year_id');
        if (! $yearId) {
            $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        }

        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

        if (is_null($coreTypeId) || is_null($optionalTypeId)) {
            return response()->json([
                'message' => 'Module types not configured. Please ensure CORE and OPTIONAL types exist in the database.',
                'error' => 'Missing module types',
            ], 500);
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

        $selectionRules = $track->selectionRules()->where('year_id', $yearId)->get();

        return response()->json([
            'data' => [
                'track_id' => $track->track_id,
                'track_name' => $track->track_name,
                'track_code' => $track->track_code,
                'description' => $track->description,
                'color_hex' => $track->color_hex,
                'is_active' => $track->is_active,
                'is_general' => $track->is_general,
                'min_students' => $track->min_students ?? 5,
                'created_at' => $track->created_at,
                'core_modules' => $coreModules,
                'optional_modules' => $optionalModules,
                'selection_rules' => $selectionRules,
            ],
        ]);
    }

    public function store(StoreTrackRequest $request): JsonResponse
    {
        $data = $request->validated();

        // Always use CURRENT active year for new configuration
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        if (! $yearId) {
            return response()->json(['message' => 'No active academic year found'], 500);
        }

        $optionalIds = $data['optionalModuleIds'] ?? [];
        $optionalMin = $data['optionalModulesMinRequired'] ?? null;

        // Get module type IDs with null checks
        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');
        $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');

        if (is_null($coreTypeId) || is_null($optionalTypeId) || is_null($commonTypeId)) {
            return response()->json([
                'message' => 'Module types not configured. Please ensure CORE, OPTIONAL, and COMMON_ALL types exist in the database.',
                'error' => 'Missing module types',
            ], 500);
        }

        // Validate modules are not COMMON_ALL (safety check)
        // Note: For COMMON_ALL check we need to check if they are assigned as COMMON_ALL in THIS year
        $allModuleIds = array_merge(
            $data['coreModuleIds'] ?? [],
            $optionalIds
        );

        if (! empty($allModuleIds) && $commonTypeId) {
            // Check if any of these modules are already assigned as COMMON_ALL type
            $commonModules = DB::table('track_modules')
                ->where('year_id', $yearId)
                ->whereIn('module_id', $allModuleIds)
                ->where('module_type_id', $commonTypeId)
                ->distinct()
                ->pluck('module_id')
                ->toArray();

            if (! empty($commonModules)) {
                return response()->json([
                    'message' => 'COMMON_ALL modules cannot be assigned to tracks',
                    'errors' => ['common_modules' => 'One or more selected modules are marked as COMMON_ALL'],
                ], 422);
            }
        }

        DB::beginTransaction();
        try {
            // Create track
            $track = Track::create([
                'track_name' => $data['track_name'],
                'track_code' => $data['track_code'],
                'description' => $data['description'] ?? null,
                'color_hex' => $data['color_hex'] ?? null,
                'is_active' => $data['is_active'] ?? false,
                'min_students' => $data['min_students'] ?? 5,
                'is_general' => false, // Default to false
                'created_by' => auth()->id() ?? null,
                'created_at' => now(),
            ]);

            // Attach core modules
            if (! empty($data['coreModuleIds'])) {
                foreach ($data['coreModuleIds'] as $index => $moduleId) {
                    DB::table('track_modules')->insert([
                        'track_id' => $track->track_id,
                        'module_id' => $moduleId,
                        'module_type_id' => $coreTypeId,
                        'selection_group' => null,
                        'display_order' => $index + 1,
                        'year_id' => $yearId,
                    ]);
                }
            }

            // Attach optional modules
            if (! empty($optionalIds)) {
                foreach ($optionalIds as $index => $moduleId) {
                    DB::table('track_modules')->insert([
                        'track_id' => $track->track_id,
                        'module_id' => $moduleId,
                        'module_type_id' => $optionalTypeId,
                        'selection_group' => 1, // Default group for optional
                        'display_order' => $index + 1,
                        'year_id' => $yearId,
                    ]);
                }
            }

            // Create selection rule
            if (! empty($optionalIds) && isset($optionalMin)) {
                $requiredCount = $optionalMin;

                if (count($optionalIds) < $requiredCount) {
                    DB::rollBack();

                    return response()->json([
                        'message' => 'Invalid configuration',
                        'errors' => ['optionalModulesMinRequired' => "Cannot require {$requiredCount} modules when only ".count($data['optionalModuleIds']).' optional modules are assigned'],
                    ], 422);
                }

                TrackSelectionRule::create([
                    'track_id' => $track->track_id,
                    'selection_group' => 1,
                    'min_required' => $requiredCount,
                    'rule_description' => "Must select exactly {$requiredCount} optional module(s)",
                    'year_id' => $yearId,
                ]);
            }

            DB::commit();

            // Log activity
            $user = auth()->user();
            $performedBy = $user ? $user->user_id : null;
            ActivityLog::log('track', (string) $track->track_id, 'created', "Track '{$track->track_name}' created", [
                'track_code' => $track->track_code,
                'is_active' => $track->is_active,
                'core_modules_count' => count($data['coreModuleIds'] ?? []),
                'optional_modules_count' => count($optionalIds),
                'year_id' => $yearId,
            ], $performedBy);

            // Reload track without modules relationship to avoid timestamp issues
            $track->refresh();
            $track->load('selectionRules');

            return response()->json([
                'message' => 'Track created successfully',
                'data' => $track,
            ], 201);

        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json([
                'message' => 'Failed to create track.',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    public function update(UpdateTrackRequest $request, Track $track): JsonResponse
    {
        $data = $request->validated();

        // Always use CURRENT active year for updates
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        if (! $yearId) {
            return response()->json(['message' => 'No active academic year found'], 500);
        }

        $optionalIds = $data['optionalModuleIds'] ?? [];
        $optionalMin = $data['optionalModulesMinRequired'] ?? null;

        // Get module type IDs with null checks
        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');
        $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');

        if (is_null($coreTypeId) || is_null($optionalTypeId) || is_null($commonTypeId)) {
            return response()->json([
                'message' => 'Module types not configured. Please ensure CORE, OPTIONAL, and COMMON_ALL types exist in the database.',
                'error' => 'Missing module types',
            ], 500);
        }

        // Validate modules are not COMMON_ALL (safety check)
        $allModuleIds = array_merge(
            $data['coreModuleIds'] ?? [],
            $data['optionalModuleIds'] ?? []
        );

        if (! empty($allModuleIds) && $commonTypeId) {
            $commonModules = DB::table('track_modules')
                ->where('year_id', $yearId) // Check within current year
                ->whereIn('module_id', $allModuleIds)
                ->where('module_type_id', $commonTypeId)
                ->distinct()
                ->pluck('module_id')
                ->toArray();

            if (! empty($commonModules)) {
                return response()->json([
                    'message' => 'COMMON_ALL modules cannot be assigned to tracks',
                    'errors' => ['common_modules' => 'One or more selected modules are marked as COMMON_ALL'],
                ], 422);
            }
        }

        // Check if form is open logic... (omitted standard checks for brevity in plan, but keeping in code)
        // ... (keeping existing confirmation logic)

        $formStatus = DB::table('system_configuration')
            ->where('config_key', 'enrollment_status')
            ->value('config_value') ?? 'closed';

        $isFormOpen = $formStatus === 'open';
        $isActiveTrack = $track->is_active;

        $affectedStudentsCount = 0;
        $affectedStudentsCount = DB::table('student_track_preferences')
            ->where('track_id', $track->track_id)
            ->where('year_id', $yearId)
            ->distinct('user_id')
            ->count('user_id');

        $confirmed = request()->input('confirm', false);

        $needsConfirmation = ($isFormOpen && $isActiveTrack) || $affectedStudentsCount > 0;

        if ($needsConfirmation && ! $confirmed) {
            $warnings = [];
            if ($isFormOpen && $isActiveTrack) {
                $warnings[] = 'The enrollment form is currently OPEN and this track is published.';
            }
            if ($affectedStudentsCount > 0) {
                $warnings[] = "{$affectedStudentsCount} student(s) have already selected this track for the current academic year.";
            }

            return response()->json([
                'warning' => true,
                'requires_confirmation' => true,
                'message' => "Track '{$track->track_name}' requires confirmation before updating.",
                'warnings' => $warnings,
                'track_name' => $track->track_name,
                'is_form_open' => $isFormOpen,
                'affected_students_count' => $affectedStudentsCount,
            ], 200);
        }

        DB::beginTransaction();
        try {
            // Store old values for activity log
            $oldValues = [
                'track_name' => $track->track_name,
                'track_code' => $track->track_code,
                'is_active' => $track->is_active,
            ];

            // Update track
            $track->update([
                'track_name' => $data['track_name'],
                'track_code' => $data['track_code'],
                'description' => $data['description'] ?? null,
                'color_hex' => $data['color_hex'] ?? null,
                'is_active' => $data['is_active'] ?? false,
                'min_students' => $data['min_students'] ?? $track->min_students ?? 5,
            ]);

            $statusChanged = $oldValues['is_active'] !== $data['is_active'];
            $action = $statusChanged ? ($data['is_active'] ? 'published' : 'unpublished') : 'updated';

            // Remove existing module associations FOR THIS YEAR ONLY
            DB::table('track_modules')
                ->where('track_id', $track->track_id)
                ->where('year_id', $yearId)
                ->delete();

            // Attach core modules
            if (! empty($data['coreModuleIds'])) {
                foreach ($data['coreModuleIds'] as $index => $moduleId) {
                    DB::table('track_modules')->insert([
                        'track_id' => $track->track_id,
                        'module_id' => $moduleId,
                        'module_type_id' => $coreTypeId,
                        'selection_group' => null,
                        'display_order' => $index + 1,
                        'year_id' => $yearId,
                    ]);
                }
            }

            // Attach optional modules
            if (! empty($optionalIds)) {
                foreach ($optionalIds as $index => $moduleId) {
                    DB::table('track_modules')->insert([
                        'track_id' => $track->track_id,
                        'module_id' => $moduleId,
                        'module_type_id' => $optionalTypeId,
                        'selection_group' => 1,
                        'display_order' => $index + 1,
                        'year_id' => $yearId,
                    ]);
                }
            }

            // Update selection rules (Assuming rules are global? Or should be year specific?
            // User requested track_modules year-tied. selection-rules likely stick to track.
            // If rules differ per year, we need year_id in track_selection_rules too.
            // For now assuming rules (min optional) are stable or global for the track.)

            DB::table('track_selection_rules')
                ->where('track_id', $track->track_id)
                ->where('selection_group', 1)
                ->where('year_id', $yearId)
                ->delete();

            if (! empty($optionalIds) && isset($optionalMin)) {
                $requiredCount = $optionalMin;
                TrackSelectionRule::create([
                    'track_id' => $track->track_id,
                    'selection_group' => 1,
                    'min_required' => $requiredCount,
                    'rule_description' => "Must select exactly {$requiredCount} optional module(s)",
                    'year_id' => $yearId,
                ]);
            }

            DB::commit();

            // Log activity
            $user = auth()->user();
            $performedBy = $user ? $user->user_id : null;
            $description = $statusChanged
                ? (($data['is_active'] ?? false) ? "Track '{$track->track_name}' published" : "Track '{$track->track_name}' unpublished")
                : "Track '{$track->track_name}' updated";
            ActivityLog::log('track', (string) $track->track_id, $action, $description, [
                'old_values' => $oldValues,
                'new_values' => [
                    'track_name' => $data['track_name'],
                    'track_code' => $data['track_code'],
                    'is_active' => $data['is_active'] ?? false,
                ],
            ], $performedBy);

            $track->refresh();
            $track->load('selectionRules');

            return response()->json([
                'message' => 'Track updated successfully',
                'data' => $track,
            ]);

        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json([
                'message' => 'Failed to update track.',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    public function destroy(Track $track): JsonResponse
    {
        $formStatus = DB::table('system_configuration')
            ->where('config_key', 'enrollment_status')
            ->value('config_value') ?? 'closed';

        $isFormOpen = $formStatus === 'open';
        $isActiveTrack = $track->is_active;

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        $affectedStudentsCount = 0;
        if ($currentYear) {
            $affectedStudentsCount = DB::table('student_track_preferences')
                ->where('track_id', $track->track_id)
                ->where('year_id', $currentYear->year_id)
                ->distinct('user_id')
                ->count('user_id');
        }

        $request = request();
        $confirmed = $request->input('confirm', false);

        $needsConfirmation = ($isFormOpen && $isActiveTrack) || $affectedStudentsCount > 0;

        if ($needsConfirmation && ! $confirmed) {
            $warnings = [];
            if ($isFormOpen && $isActiveTrack) {
                $warnings[] = 'The enrollment form is currently OPEN and this track is published.';
            }
            if ($affectedStudentsCount > 0) {
                $warnings[] = "{$affectedStudentsCount} student(s) have already selected this track for the current academic year.";
            }

            return response()->json([
                'warning' => true,
                'requires_confirmation' => true,
                'message' => "Track '{$track->track_name}' requires confirmation before deletion.",
                'warnings' => $warnings,
                'track_name' => $track->track_name,
                'is_form_open' => $isFormOpen,
                'is_active_track' => $isActiveTrack,
                'affected_students_count' => $affectedStudentsCount,
            ], 200);
        }

        DB::beginTransaction();
        try {
            // Store track info for activity log before deletion
            $trackInfo = [
                'track_id' => $track->track_id,
                'track_name' => $track->track_name,
                'track_code' => $track->track_code,
            ];

            // Soft delete the track (preserves track_modules and selection_rules for historical data)
            // SoftDeletes trait on Track model will set deleted_at timestamp
            $track->delete();

            DB::commit();

            // Log activity
            $user = auth()->user();
            $performedBy = $user ? $user->user_id : null;
            ActivityLog::log('track', (string) $trackInfo['track_id'], 'deleted', "Track '{$trackInfo['track_name']}' deleted (soft delete)", $trackInfo, $performedBy);

            return response()->json([
                'message' => 'Track deleted successfully',
            ]);
        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json([
                'message' => 'Failed to delete track.',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    /**
     * List soft-deleted (archived) tracks.
     */
    public function archived(): JsonResponse
    {
        $tracks = Track::onlyTrashed()
            ->select('track_id', 'track_name', 'track_code', 'color_hex', 'deleted_at')
            ->orderBy('deleted_at', 'desc')
            ->get();

        return response()->json(['data' => $tracks]);
    }

    /**
     * Restore a soft-deleted track.
     */
    public function restore($id): JsonResponse
    {
        $track = Track::onlyTrashed()->where('track_id', $id)->first();

        if (! $track) {
            return response()->json(['message' => 'Archived track not found'], 404);
        }

        $track->restore();

        $user = auth()->user();
        ActivityLog::log('track', (string) $track->track_id, 'restored', "Track '{$track->track_name}' restored from archive", [
            'track_code' => $track->track_code,
        ], $user ? $user->user_id : null);

        return response()->json(['message' => 'Track restored successfully', 'data' => $track]);
    }

    /**
     * Get activity logs for a track
     */
    public function getActivityLogs(Request $request, $trackId): JsonResponse
    {
        $logs = ActivityLog::where('loggable_type', 'track')
            ->where('loggable_id', (string) $trackId)
            ->with('performer:user_id,first_name,last_name,email')
            ->orderBy('created_at', 'desc')
            ->limit(100)
            ->get();

        return response()->json(['data' => $logs]);
    }
}
