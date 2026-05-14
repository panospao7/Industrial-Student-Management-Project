<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Module;
use App\Models\ModuleType;
use App\Models\Track;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CurriculumController extends Controller
{
    /**
     * Get the unified curriculum plan showing modules and their track assignments.
     */
    public function getPlan(Request $request)
    {
        $requestedYearId = $request->query('year_id');
        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        if ($requestedYearId && ! is_numeric($requestedYearId)) {
            return response()->json(['message' => 'Invalid year_id'], 400);
        }
        $yearIdToUse = $requestedYearId ? (int) $requestedYearId : $currentYearId;

        // Determine if we are looking at a historical snapshot
        $isHistorical = (string) $yearIdToUse !== (string) $currentYearId;

        $totalStudents = DB::table('intake_students')
            ->where('year_id', $yearIdToUse)
            ->count();

        // Get Module Type IDs dynamically
        $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');
        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');
        $replacementTypeId = ModuleType::where('type_name', ModuleType::REPLACEMENT_OPTIONAL)->value('type_id');

        $tracks = Track::with(['modules' => function ($query) use ($yearIdToUse) {
            $query->wherePivot('year_id', $yearIdToUse)
                ->withPivot(['semester', 'is_selectable', 'module_type_id', 'selection_group']);
        }])
            ->where('is_active', true)
            ->select('tracks.*', DB::raw("(SELECT COUNT(*) FROM student_track_preferences WHERE track_id = tracks.track_id AND preference_rank = 1 AND status = 'submitted' AND year_id = $yearIdToUse) as enrollment_count"))
            ->get();

        // Optional module counts: PRIMARY track only, exclude fallbacks (category='extra')
        // Align with AnalyticsController: only count mandatory selections from primary track
        $optionalPerTrack = DB::table('student_module_preferences as smp')
            ->join('student_track_preferences as stp', function ($join) use ($yearIdToUse) {
                $join->on('stp.user_id', '=', 'smp.user_id')
                    ->on('stp.track_id', '=', 'smp.track_id')
                    ->where('stp.preference_rank', 1)
                    ->where('stp.year_id', $yearIdToUse)
                    ->where('stp.status', 'submitted');
            })
            ->leftJoin('track_selection_rules as tsr', function ($join) use ($yearIdToUse) {
                $join->on('tsr.track_id', '=', 'stp.track_id')
                    ->where('tsr.year_id', $yearIdToUse)
                    ->where(function ($q) {
                        $q->where('tsr.selection_group', 1)->orWhereNull('tsr.selection_group');
                    });
            })
            ->where('smp.year_id', $yearIdToUse)
            ->where('smp.status', 'submitted')
            ->where('smp.category', 'mandatory')
            ->whereRaw('smp.preference_rank <= COALESCE(tsr.min_required, 2)')
            ->select('smp.module_id', 'smp.track_id', DB::raw('COUNT(DISTINCT smp.user_id) as cnt'))
            ->groupBy('smp.module_id', 'smp.track_id')
            ->get();

        $optionalByModuleTrack = [];
        foreach ($optionalPerTrack as $row) {
            $optionalByModuleTrack[$row->module_id][$row->track_id] = (int) $row->cnt;
        }

        $trackPrimaryCounts = DB::table('student_track_preferences')
            ->where('year_id', $yearIdToUse)
            ->where('preference_rank', 1)
            ->where('status', 'submitted')
            ->select('track_id', DB::raw('COUNT(*) as total'))
            ->groupBy('track_id')
            ->pluck('total', 'track_id');

        $trackCOREIdsMap = [];
        $allTracksForCore = DB::table('track_modules')
            ->join('module_types', 'track_modules.module_type_id', '=', 'module_types.type_id')
            ->where('track_modules.year_id', $yearIdToUse)
            ->whereIn('module_types.type_name', ['CORE', 'COMMON_ALL'])
            ->select('track_modules.track_id', 'track_modules.module_id')
            ->get()
            ->groupBy('module_id');

        $modulesMap = [];
        $trackData = [];

        // PASS 1: Build the assignment map strictly based on Form State
        foreach ($tracks as $track) {
            $hasDraft = ! $isHistorical && ! empty($track->draft_configuration);
            /** @var int|null $enrollmentCount */
            $enrollmentCount = $track->enrollment_count;
            $trackData[] = [
                'track_id' => $track->track_id,
                'track_name' => $track->track_name,
                'color_hex' => $track->color_hex,
                'min_students' => $track->min_students ?? 5,
                'enrollment_count' => (int) $enrollmentCount,
                'has_draft' => $hasDraft,
            ];

            $draftMap = [];
            if ($hasDraft) {
                // Determine valid modules strictly from draft
                foreach ($track->draft_configuration as $draftMod) {
                    $modId = $draftMod['module_id'];
                    $draftMap[$modId] = $draftMod;
                }
            }

            foreach ($track->modules as $module) {
                $modId = $module->module_id;

                // Get default values from published state
                $semester = $module->pivot->semester;
                $isSelectable = $module->pivot->is_selectable;
                $isDraft = false;

                // Apply draft changes if they exist (draft overlays published)
                if ($hasDraft && isset($draftMap[$modId])) {
                    $semester = $draftMap[$modId]['semester'];
                    $isSelectable = isset($draftMap[$modId]['is_selectable'])
                        ? $draftMap[$modId]['is_selectable']
                        : $module->pivot->is_selectable;
                    $isDraft = true;
                }

                // Skip inactive modules
                if (! $module->is_active) {
                    continue;
                }

                $isCore = ($module->pivot->module_type_id == $coreTypeId);
                $isCommon = ($module->pivot->module_type_id == $commonTypeId);
                $isReplacement = ($module->pivot->module_type_id == $replacementTypeId);

                // REPLACEMENT_OPTIONAL modules are not part of the standard curriculum planner/form flow
                if ($isReplacement) {
                    continue;
                }

                // Ignore unselected optional modules
                // (these reflect modules the admin explicitly unchecked from being offered to students in the form)
                if (! $isCore && ! $isCommon && ! ((bool) $isSelectable)) {
                    continue;
                }

                if (! isset($modulesMap[$modId])) {
                    // Global counts: all students who have this as CORE (any track) or mandatory optional (primary track)
                    $coreCount = 0;
                    if ($allTracksForCore->has($modId)) {
                        foreach ($allTracksForCore->get($modId) as $row) {
                            $coreCount += ($trackPrimaryCounts[$row->track_id] ?? 0);
                        }
                    }
                    $optionalCount = 0;
                    foreach ($optionalByModuleTrack[$modId] ?? [] as $cnt) {
                        $optionalCount += $cnt;
                    }
                    $totalEnrollment = $isCommon ? $totalStudents : ($coreCount + $optionalCount);

                    $modulesMap[$modId] = [
                        'module_id' => $module->module_id,
                        'module_code' => $module->module_code,
                        'module_name' => $module->module_name,
                        'credits' => $module->credits,
                        'min_capacity' => $module->min_capacity ?? 5,
                        'core_count' => $isCommon ? $totalStudents : $coreCount,
                        'optional_count' => $isCommon ? 0 : $optionalCount,
                        'total_enrollment' => $totalEnrollment,
                        'assignments' => [],
                    ];
                }

                // Track conflict prevention: We determine the "authoritative" semester.
                // Priority: COMMON_ALL -> CORE -> FIRST SEEN
                if (! isset($modulesMap[$modId]['_authoritative_semester'])) {
                    $modulesMap[$modId]['_authoritative_semester'] = $semester;
                    $modulesMap[$modId]['_authoritative_priority'] = 3; // 3=default, 2=core, 1=common
                }

                $currentPriority = $isCommon ? 1 : ($isCore ? 2 : 3);

                if ($currentPriority < $modulesMap[$modId]['_authoritative_priority'] && $semester && $semester !== 'UNASSIGNED') {
                    $modulesMap[$modId]['_authoritative_semester'] = $semester;
                    $modulesMap[$modId]['_authoritative_priority'] = $currentPriority;
                }

                $modulesMap[$modId]['assignments'][] = [
                    'track_id' => $track->track_id,
                    'track_name' => $track->track_name,
                    'color_hex' => $track->color_hex,
                    'semester' => $semester, // Temporary, will be overridden in pass 2
                    'original_semester' => $semester,
                    'is_selectable' => $isSelectable,
                    'is_core' => $isCore,
                    'module_type_id' => $module->pivot->module_type_id,
                    'is_draft' => $isDraft,
                ];
            }
        }

        // PASS 2: Semester Auto-Correction (Conflict Prevention)
        foreach ($modulesMap as $modId => &$modData) {
            $authoritativeSemester = $modData['_authoritative_semester'];

            // Apply authoritative semester to ALL assignments for this module
            foreach ($modData['assignments'] as &$assignment) {
                if ($authoritativeSemester && $authoritativeSemester !== 'UNASSIGNED') {
                    $assignment['semester'] = $authoritativeSemester;
                }
            }

            // Clean up internal metadata
            unset($modData['_authoritative_semester']);
            unset($modData['_authoritative_priority']);
        }
        unset($modData); // break reference

        return response()->json([
            'success' => true,
            'data' => [
                'modules' => array_values($modulesMap),
                'tracks' => $trackData,
                'total_students' => $totalStudents,
                'is_historical' => $isHistorical,
            ],
        ]);
    }

    /**
     * Bulk update drafts for multiple tracks at once.
     */
    public function updatePlan(Request $request)
    {
        $validated = $request->validate([
            'track_drafts' => 'required|array',
            'track_drafts.*' => 'array',
            'track_drafts.*.*.module_id' => 'required|integer',
            'track_drafts.*.*.semester' => 'nullable|string',
            'track_drafts.*.*.is_selectable' => 'boolean',
        ]);

        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');

        // First pass: collect all common module semester changes from all track_drafts
        $commonModuleSemesters = [];
        if ($commonTypeId) {
            foreach ($validated['track_drafts'] as $trackId => $draftModules) {
                foreach ($draftModules as $newMod) {
                    $modId = $newMod['module_id'];
                    // Check if this module is common in any track
                    $isCommon = DB::table('track_modules')
                        ->where('module_id', $modId)
                        ->where('year_id', $currentYearId)
                        ->where('module_type_id', $commonTypeId)
                        ->exists();

                    if ($isCommon && ! empty($newMod['semester'])) {
                        $commonModuleSemesters[$modId] = $newMod['semester'];
                    }
                }
            }
        }

        DB::beginTransaction();
        try {
            foreach ($validated['track_drafts'] as $trackId => $draftModules) {
                $track = Track::findOrFail($trackId);

                // We should merge the incoming planner state (which only knows about semesters)
                // with the existing valid draft configuration (which knows about is_selectable, etc.)
                $existingDraft = $track->draft_configuration;

                // If no draft exists, simulate one from the currently published state
                if (empty($existingDraft)) {
                    $published = DB::table('track_modules')
                        ->where('track_id', $trackId)
                        ->where('year_id', $currentYearId)
                        ->get();

                    $existingDraft = [];
                    foreach ($published as $pubMod) {
                        $existingDraft[] = [
                            'module_id' => $pubMod->module_id,
                            'semester' => $pubMod->semester,
                            'is_selectable' => (bool) $pubMod->is_selectable,
                        ];
                    }
                }

                $existingMap = [];
                foreach ($existingDraft as $mod) {
                    $existingMap[$mod['module_id']] = $mod;
                }

                // Update the semesters of the modules passed from the planner
                foreach ($draftModules as $newMod) {
                    $modId = $newMod['module_id'];
                    if (isset($existingMap[$modId])) {
                        $existingMap[$modId]['semester'] = $newMod['semester'];
                    }
                }

                // Convert back to sequential array to persist
                $track->draft_configuration = array_values($existingMap);
                $track->save();

                ActivityLog::log(
                    'App\\Models\\Track',
                    $trackId,
                    'draft_updated',
                    "Updated draft configuration for track '{$track->track_name}' via Curriculum Planner",
                    [
                        'track_id' => $trackId,
                        'track_name' => $track->track_name,
                        'modules_count' => count($draftModules),
                        'source' => 'curriculum_planner',
                    ],
                    auth()->id()
                );
            }

            // Apply common module semester changes to ALL active tracks (not just those in the request)
            if (! empty($commonModuleSemesters)) {
                $allTracks = Track::where('is_active', true)->get();

                foreach ($allTracks as $track) {
                    $draft = $track->draft_configuration;
                    if (empty($draft)) {
                        // If no draft, create one from published state
                        $published = DB::table('track_modules')
                            ->where('track_id', $track->track_id)
                            ->where('year_id', $currentYearId)
                            ->get();

                        $draft = [];
                        foreach ($published as $pubMod) {
                            $draft[] = [
                                'module_id' => $pubMod->module_id,
                                'semester' => $pubMod->semester,
                                'is_selectable' => (bool) $pubMod->is_selectable,
                            ];
                        }
                    }

                    if (empty($draft)) {
                        continue;
                    }

                    $changed = false;
                    foreach ($draft as &$mod) {
                        $modId = $mod['module_id'];
                        if (isset($commonModuleSemesters[$modId]) && $mod['semester'] !== $commonModuleSemesters[$modId]) {
                            $mod['semester'] = $commonModuleSemesters[$modId];
                            $changed = true;
                        }
                    }

                    if ($changed) {
                        $track->draft_configuration = array_values($draft);
                        $track->save();
                    }
                }
            }

            DB::commit();

            return response()->json([
                'success' => true,
                'message' => 'Curriculum plan updated successfully.',
            ]);
        } catch (\Exception $e) {
            DB::rollBack();

            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    /**
     * Validates the current curriculum plan.
     */
    public function validatePlan()
    {
        // Placeholder for advanced backend validations
        return response()->json([
            'success' => true,
            'can_open' => true,
            'warnings' => [],
        ]);
    }
}
