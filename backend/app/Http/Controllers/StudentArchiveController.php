<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StudentArchiveController extends Controller
{
    /**
     * List archived students (previous academic years or explicitly archived),
     * excluding records older than 2 years for retention (unless include_all=true).
     * Includes historical track and module preferences for each student.
     */
    public function archive(Request $request): JsonResponse
    {
        $currentYear = DB::table('academic_years')->where('is_current', true)->first();

        if (! $currentYear) {
            return response()->json([
                'message' => 'No active academic year found',
                'data' => [],
            ]);
        }

        $includeAll = $request->boolean('include_all');
        $twoYearsAgo = now()->subYears(2);

        // Get user IDs that have been restored (have active record in current year)
        $restoredUserIds = DB::table('intake_students')
            ->where('year_id', $currentYear->year_id)
            ->whereNull('archived_at')  // Not archived = restored
            ->pluck('user_id')
            ->toArray();

        $students = DB::table('intake_students as i')
            ->join('users as u', 'i.user_id', '=', 'u.user_id')
            ->join('academic_years as y', 'i.year_id', '=', 'y.year_id')
            ->where('i.year_id', '!=', $currentYear->year_id)
            ->whereNotNull('i.archived_at')  // ONLY archived students
            ->when(! $includeAll, fn ($q) => $q->where('i.archived_at', '>=', $twoYearsAgo))  // Within retention window
            ->whereNotIn('i.user_id', $restoredUserIds)  // Exclude restored students
            ->select(
                'u.user_id',
                'u.registration_number',
                'u.first_name',
                'u.last_name',
                'u.email',
                'y.year_label',
                'y.year_id as intake_year_id',
                'i.is_active',
                'i.inactive_reason',
                'i.inactive_at',
                'i.archived_at',
                'i.enrollment_completed_at'
            )
            ->orderByDesc('y.start_date')
            ->get();

        // Get all user IDs for batch querying
        $userIds = $students->pluck('user_id')->toArray();
        $intakeYearIds = $students->pluck('intake_year_id')->unique()->toArray();

        // Fetch all track preferences for these students (use leftJoin to include soft-deleted tracks)
        $allTrackPrefs = DB::table('student_track_preferences as stp')
            ->leftJoin('tracks as t', 'stp.track_id', '=', 't.track_id')
            ->whereIn('stp.user_id', $userIds)
            ->whereIn('stp.year_id', $intakeYearIds)
            ->where('stp.status', 'submitted')
            ->select('stp.user_id', 'stp.year_id', 't.track_id', 't.track_name', 't.track_code', 't.color_hex', 'stp.preference_rank', 't.deleted_at as track_deleted')
            ->get()
            ->groupBy(function ($item) {
                return $item->user_id.'_'.$item->year_id;
            });

        // Fetch all module preferences for these students (use leftJoin to include soft-deleted modules)
        $allModulePrefs = DB::table('student_module_preferences as smp')
            ->leftJoin('modules as m', 'smp.module_id', '=', 'm.module_id')
            ->whereIn('smp.user_id', $userIds)
            ->whereIn('smp.year_id', $intakeYearIds)
            ->where('smp.status', 'submitted')
            ->select('smp.user_id', 'smp.year_id', 'smp.track_id', 'm.module_id', 'm.module_code', 'm.module_name', 'm.credits', 'smp.category', 'smp.preference_rank', 'm.deleted_at as module_deleted')
            ->get()
            ->groupBy(function ($item) {
                return $item->user_id.'_'.$item->year_id;
            });

        // Fetch track modules (core modules) for context (use leftJoin to include soft-deleted modules)
        $trackModules = DB::table('track_modules as tm')
            ->leftJoin('modules as m', 'tm.module_id', '=', 'm.module_id')
            ->join('module_types as mt', 'tm.module_type_id', '=', 'mt.type_id')
            ->whereIn('tm.year_id', $intakeYearIds)
            ->select('tm.track_id', 'tm.year_id', 'm.module_id', 'm.module_code', 'm.module_name', 'm.credits', 'mt.type_name')
            ->get()
            ->groupBy(function ($item) {
                return $item->track_id.'_'.$item->year_id;
            });

        $data = $students->map(function ($student) use ($allTrackPrefs, $allModulePrefs, $trackModules) {
            $key = $student->user_id.'_'.$student->intake_year_id;
            $trackPrefs = $allTrackPrefs->get($key) ?? collect();
            $modulePrefs = $allModulePrefs->get($key) ?? collect();

            // Get primary and secondary track
            $primaryTrack = $trackPrefs->firstWhere('preference_rank', 1);
            $secondaryTrack = $trackPrefs->firstWhere('preference_rank', 2);

            // Get core modules for tracks
            $primaryCoreModules = collect();
            $secondaryCoreModules = collect();
            if ($primaryTrack) {
                $trackKey = $primaryTrack->track_id.'_'.$student->intake_year_id;
                $primaryCoreModules = ($trackModules->get($trackKey) ?? collect())->where('type_name', 'CORE');
            }
            if ($secondaryTrack) {
                $trackKey = $secondaryTrack->track_id.'_'.$student->intake_year_id;
                $secondaryCoreModules = ($trackModules->get($trackKey) ?? collect())->where('type_name', 'CORE');
            }

            // Build modules list: student selected modules + core modules
            $allModules = collect();

            // Add student selected modules
            foreach ($modulePrefs as $mp) {
                $isPrimary = $primaryTrack && $mp->track_id == $primaryTrack->track_id;
                $isSecondary = $secondaryTrack && $mp->track_id == $secondaryTrack->track_id;

                $allModules->push([
                    'id' => $mp->module_id,
                    'code' => $mp->module_code,
                    'name' => $mp->module_name,
                    'credits' => $mp->credits,
                    'type' => $mp->category === 'mandatory' ? 'OPTIONAL' : 'REPLACEMENT_OPTIONAL',
                    'primary_track_type' => $isPrimary ? ($mp->category === 'mandatory' ? 'OPTIONAL' : 'REPLACEMENT_OPTIONAL') : null,
                    'secondary_track_type' => $isSecondary ? ($mp->category === 'mandatory' ? 'OPTIONAL' : 'REPLACEMENT_OPTIONAL') : null,
                ]);
            }

            // Add core modules for primary track
            foreach ($primaryCoreModules as $cm) {
                if (! $allModules->contains('id', $cm->module_id)) {
                    $allModules->push([
                        'id' => $cm->module_id,
                        'code' => $cm->module_code,
                        'name' => $cm->module_name,
                        'credits' => $cm->credits,
                        'type' => 'CORE',
                        'primary_track_type' => 'CORE',
                        'secondary_track_type' => null,
                    ]);
                }
            }

            // Add core modules for secondary track
            foreach ($secondaryCoreModules as $cm) {
                $existing = $allModules->firstWhere('id', $cm->module_id);
                if ($existing) {
                    // Update existing module to also mark secondary track type
                    $allModules = $allModules->map(function ($m) use ($cm) {
                        if ($m['id'] == $cm->module_id) {
                            $m['secondary_track_type'] = 'CORE';
                        }

                        return $m;
                    });
                } else {
                    $allModules->push([
                        'id' => $cm->module_id,
                        'code' => $cm->module_code,
                        'name' => $cm->module_name,
                        'credits' => $cm->credits,
                        'type' => 'CORE',
                        'primary_track_type' => null,
                        'secondary_track_type' => 'CORE',
                    ]);
                }
            }

            // Determine status
            // A submission is only 'success' if both track and module prefs exist AND
            // every module preference still belongs to the track's curriculum for the intake year.
            $status = 'destructive'; // Not Started
            if ($trackPrefs->isNotEmpty() && $modulePrefs->isNotEmpty()) {
                // Check that each module preference is still in the track_modules curriculum
                $allModulesInCurriculum = $modulePrefs->every(function ($mp) use ($trackModules, $student) {
                    $trackKey = $mp->track_id.'_'.$student->intake_year_id;
                    $curriculumModuleIds = ($trackModules->get($trackKey) ?? collect())->pluck('module_id');

                    return $curriculumModuleIds->contains($mp->module_id);
                });
                $status = $allModulesInCurriculum ? 'success' : 'warning';
            } elseif ($trackPrefs->isNotEmpty() || $modulePrefs->isNotEmpty()) {
                $status = 'warning'; // Incomplete
            }

            return [
                'id' => $student->user_id,
                'registration_number' => $student->registration_number,
                'name' => $student->first_name.' '.$student->last_name,
                'email' => $student->email,
                'academic_year' => $student->year_label,
                'year_id' => $student->intake_year_id,
                'is_active' => (bool) $student->is_active,
                'inactive_reason' => $student->inactive_reason,
                'inactive_at' => $student->inactive_at,
                'archived_at' => $student->archived_at,
                'track' => $primaryTrack ? $primaryTrack->track_name : 'N/A',
                'track_color' => $primaryTrack ? $primaryTrack->color_hex : null,
                'secondary_track' => $secondaryTrack ? [
                    'id' => $secondaryTrack->track_id,
                    'name' => $secondaryTrack->track_name,
                    'color' => $secondaryTrack->color_hex,
                ] : null,
                'status' => $status,
                'modulesSelected' => $allModules->count(),
                'details' => [
                    'modules' => $allModules->values()->toArray(),
                    'primary_track_id' => $primaryTrack ? $primaryTrack->track_id : null,
                    'secondary_track_id' => $secondaryTrack ? $secondaryTrack->track_id : null,
                    'joined_at' => $student->enrollment_completed_at,
                    'inactive_reason' => $student->inactive_reason,
                    'inactive_at' => $student->inactive_at,
                    'archived_at' => $student->archived_at,
                    'tracks' => $trackPrefs->map(function ($t) {
                        return [
                            'id' => $t->track_id,
                            'name' => $t->track_name,
                            'priority' => $t->preference_rank === 1 ? 'Primary' : 'Secondary',
                        ];
                    })->values()->toArray(),
                ],
            ];
        });

        return response()->json(['data' => $data]);
    }

    /**
     * Restore a student from archive into the current academic year.
     * Returns warnings if their previous tracks/modules no longer exist.
     */
    public function restore($userId): JsonResponse
    {
        $currentYear = DB::table('academic_years')->where('is_current', true)->first();

        if (! $currentYear) {
            return response()->json(['message' => 'No active academic year found'], 404);
        }

        $warnings = [];

        DB::transaction(function () use ($userId, $currentYear, &$warnings) {
            // Ensure intake row exists for current year
            $intake = DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', $currentYear->year_id)
                ->first();

            if (! $intake) {
                // Get email from users table (source of truth)
                $user = DB::table('users')->where('user_id', $userId)->first();

                if (! $user || ! $user->email) {
                    throw new \Exception('User not found or email missing');
                }

                $email = $user->email;

                DB::table('intake_students')->insert([
                    'user_id' => $userId,
                    'year_id' => $currentYear->year_id,
                    'email' => $email,
                    'email_canonical' => strtolower(trim($email)),
                    'is_active' => true,
                    'inactive_reason' => null,
                    'inactive_at' => null,
                    'archived_at' => null,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            } else {
                DB::table('intake_students')
                    ->where('user_id', $userId)
                    ->where('year_id', $currentYear->year_id)
                    ->update([
                        'is_active' => true,
                        'inactive_reason' => null,
                        'inactive_at' => null,
                        'archived_at' => null,
                        'updated_at' => now(),
                    ]);
            }

            // Validate previous track/module preferences against current catalog
            // Get the student's most recent archived year to scope the check
            $archivedRecord = DB::table('intake_students')
                ->where('user_id', $userId)
                ->where('year_id', '!=', $currentYear->year_id)
                ->whereNotNull('archived_at')
                ->orderByDesc('archived_at')
                ->first();
            $checkYearId = $archivedRecord ? $archivedRecord->year_id : null;

            $trackPrefs = DB::table('student_track_preferences')
                ->where('user_id', $userId)
                ->when($checkYearId, fn ($q) => $q->where('year_id', $checkYearId))
                ->get();

            $modulePrefs = DB::table('student_module_preferences')
                ->where('user_id', $userId)
                ->when($checkYearId, fn ($q) => $q->where('year_id', $checkYearId))
                ->get();

            if ($trackPrefs->isNotEmpty()) {
                $trackIds = $trackPrefs->pluck('track_id')->unique()->values();

                // Check if tracks still exist (not soft-deleted)
                $existingTrackIds = DB::table('tracks')
                    ->whereIn('track_id', $trackIds)
                    ->where('is_active', true)
                    ->pluck('track_id')
                    ->toArray();

                $missingTracks = $trackIds->diff($existingTrackIds);
                if ($missingTracks->isNotEmpty()) {
                    $warnings[] = 'Some previously selected tracks are no longer available.';
                }

                // Check if tracks have curriculum in the current year
                $tracksWithCurriculum = DB::table('track_modules')
                    ->whereIn('track_id', $existingTrackIds)
                    ->where('year_id', $currentYear->year_id)
                    ->distinct()
                    ->pluck('track_id')
                    ->toArray();

                $tracksWithoutCurriculum = collect($existingTrackIds)->diff($tracksWithCurriculum);
                if ($tracksWithoutCurriculum->isNotEmpty()) {
                    $warnings[] = 'Some previously selected tracks have no curriculum for the current year.';
                }
            }

            if ($modulePrefs->isNotEmpty()) {
                $moduleIds = $modulePrefs->pluck('module_id')->unique()->values();

                // Check if modules still exist (not soft-deleted)
                $existingModuleIds = DB::table('modules')
                    ->whereIn('module_id', $moduleIds)
                    ->where('is_active', true)
                    ->pluck('module_id')
                    ->toArray();

                $missingModules = $moduleIds->diff($existingModuleIds);
                if ($missingModules->isNotEmpty()) {
                    $warnings[] = 'Some previously selected modules are no longer available.';
                }

                // Check if modules are still in their respective tracks for the current year
                $modulesNotInTrack = $modulePrefs->filter(function ($pref) use ($currentYear, $existingModuleIds) {
                    // Skip modules that don't exist anymore (already warned above)
                    if (! in_array($pref->module_id, $existingModuleIds)) {
                        return false;
                    }

                    return ! DB::table('track_modules')
                        ->where('module_id', $pref->module_id)
                        ->where('track_id', $pref->track_id)
                        ->where('year_id', $currentYear->year_id)
                        ->exists();
                });

                if ($modulesNotInTrack->isNotEmpty()) {
                    $warnings[] = 'Some previously selected modules have been removed from their tracks in the current curriculum.';
                }
            }
        });

        return response()->json([
            'message' => 'Student restored to active status for current year.',
            'warnings' => $warnings,
        ]);
    }
}
