<?php

namespace App\Http\Controllers;

use App\Models\AcademicYear;
use App\Models\ActivityLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AcademicYearController extends Controller
{
    /**
     * List all academic years.
     */
    public function index()
    {
        return response()->json(AcademicYear::orderBy('start_date', 'desc')->get());
    }

    /**
     * Store a new academic year.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'year_label' => ['required', 'string', 'max:20', 'regex:/^\d{4}\/\d{4}$/', 'unique:academic_years,year_label'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after:start_date'],
            'selection_open' => ['boolean'],
            'max_modules_per_student' => ['integer', 'min:1'],
        ]);

        $year = AcademicYear::create([
            'year_label' => $validated['year_label'],
            'start_date' => $validated['start_date'],
            'end_date' => $validated['end_date'],
            'is_current' => false, // New years are never current by default
            'selection_open' => $validated['selection_open'] ?? false,
            'max_modules_per_student' => $validated['max_modules_per_student'] ?? 10,
        ]);

        // CLONE CURRICULUM from the most recent previous year
        $previousYear = AcademicYear::where('year_id', '!=', $year->year_id)
            ->orderBy('end_date', 'desc')
            ->first();

        if ($previousYear) {
            $curriculum = DB::table('track_modules')
                ->where('year_id', $previousYear->year_id)
                ->get();

            $newCurriculum = $curriculum->map(function ($item) use ($year) {
                $array = (array) $item;
                unset($array['track_module_id']); // Let DB auto-increment
                $array['year_id'] = $year->year_id;

                return $array;
            })->toArray();

            if (! empty($newCurriculum)) {
                DB::table('track_modules')->insert($newCurriculum);
            }

            // CLONE SELECTION RULES
            $rules = DB::table('track_selection_rules')
                ->where('year_id', $previousYear->year_id)
                ->get();

            $newRules = $rules->map(function ($item) use ($year) {
                $array = (array) $item;
                unset($array['rule_id']);
                $array['year_id'] = $year->year_id;

                return $array;
            })->toArray();

            if (! empty($newRules)) {
                DB::table('track_selection_rules')->insert($newRules);
            }
        }

        return response()->json($year, 201);
    }

    /**
     * Update an academic year.
     */
    public function update(Request $request, $id)
    {
        $year = AcademicYear::findOrFail($id);

        // Use the request's start_date for the after rule, or fall back to the existing model value
        $startDateForValidation = $request->input('start_date', $year->start_date->format('Y-m-d'));

        $validated = $request->validate([
            'year_label' => ['sometimes', 'string', 'max:20', 'regex:/^\d{4}\/\d{4}$/', Rule::unique('academic_years')->ignore($year->year_id, 'year_id')],
            'start_date' => ['sometimes', 'date'],
            'end_date' => ['sometimes', 'date', "after:{$startDateForValidation}"],
            'selection_open' => ['boolean'],
            'max_modules_per_student' => ['integer', 'min:1'],
        ]);

        $year->update($validated);

        return response()->json($year);
    }

    /**
     * Delete an academic.
     */
    public function destroy($id)
    {
        $year = AcademicYear::findOrFail($id);

        if ($year->is_current) {
            return response()->json(['message' => 'Cannot delete the current active academic year.'], 403);
        }

        // Prevent deletion if students are enrolled in this year
        if ($year->intakeStudents()->exists()) {
            return response()->json([
                'message' => 'Cannot delete this academic year because it has enrolled students. Archive or remove students first.',
            ], 409);
        }

        $year->delete();

        return response()->json(['message' => 'Academic year deleted successfully.']);
    }

    /**
     * Switch the current active academic year.
     * This is the "Rollover" action - archives old students, resets form config,
     * clears enrollment dates/auto-transition flags, and clears draft curriculum.
     */
    public function makeCurrent(Request $request, $id)
    {
        $targetYear = AcademicYear::findOrFail($id);

        if ($targetYear->is_current) {
            return response()->json(['message' => 'Year is already current.']);
        }

        // Warn if target year has no curriculum (but don't block)
        $hasCurriculum = DB::table('track_modules')
            ->where('year_id', $targetYear->year_id)
            ->exists();

        $archiveStudents = $request->input('archive_students', true);
        $resetFormConfig = $request->input('reset_form_config', true);

        $oldYear = AcademicYear::where('is_current', true)->first();
        $oldYearId = $oldYear?->year_id;
        $oldYearLabel = $oldYear?->year_label ?? 'none';
        $archivedCount = 0;
        $clearedDraftNames = [];

        DB::transaction(function () use ($targetYear, $oldYearId, $archiveStudents, $resetFormConfig, &$archivedCount, &$clearedDraftNames) {
            // 1. Archive students from the old year
            if ($archiveStudents && $oldYearId) {
                $archivedCount = DB::table('intake_students')
                    ->where('year_id', $oldYearId)
                    ->whereNull('archived_at')
                    ->update([
                        'archived_at' => now(),
                        'updated_at' => now(),
                    ]);
            }

            // 2. Reset form configuration (close enrollment)
            if ($resetFormConfig) {
                DB::table('system_configuration')
                    ->updateOrInsert(
                        ['config_key' => 'enrollment_status'],
                        ['config_value' => 'closed']
                    );

                if ($oldYearId) {
                    AcademicYear::where('year_id', $oldYearId)
                        ->update(['selection_open' => false]);
                }
            }

            // 3. Reset enrollment dates and auto-transition flags for clean slate
            $enrollmentKeysToReset = [
                'enrollment_start_date',
                'enrollment_deadline',
                'enrollment_closed_at',
                'enrollment_status_updated_at',
                'enrollment_auto_open_fired',
                'enrollment_auto_close_fired',
            ];
            foreach ($enrollmentKeysToReset as $key) {
                DB::table('system_configuration')
                    ->updateOrInsert(
                        ['config_key' => $key],
                        ['config_value' => null]
                    );
            }

            // 4. Clear draft_configuration on all tracks (collect names first for warning)
            $tracksWithDrafts = DB::table('tracks')
                ->whereNotNull('draft_configuration')
                ->pluck('track_name')
                ->toArray();
            $clearedDraftNames = $tracksWithDrafts;

            DB::table('tracks')
                ->whereNotNull('draft_configuration')
                ->update(['draft_configuration' => null]);

            // 5. Switch current year flags
            AcademicYear::where('is_current', true)->update(['is_current' => false]);
            $targetYear->update(['is_current' => true]);
        });

        // 6. Log the rollover action
        ActivityLog::log(
            'academic_year',
            (string) $targetYear->year_id,
            'academic_year_rollover',
            "Rolled over from {$oldYearLabel} to {$targetYear->year_label}".
                ($archivedCount > 0 ? " ({$archivedCount} students archived)" : ''),
            [
                'old_year_id' => $oldYearId,
                'old_year_label' => $oldYearLabel,
                'new_year_id' => $targetYear->year_id,
                'new_year_label' => $targetYear->year_label,
                'archived_students' => $archivedCount,
                'archive_students' => $archiveStudents,
                'reset_form_config' => $resetFormConfig,
            ],
            $request->user()?->user_id
        );

        $warnings = [];
        if (! $hasCurriculum) {
            $warnings[] = 'Target year has no curriculum (track_modules). Consider creating or cloning curriculum before students enroll.';
        }
        if (! empty($clearedDraftNames)) {
            $trackList = implode(', ', $clearedDraftNames);
            $warnings[] = "Unpublished form config drafts were discarded for the following track(s): {$trackList}.";
        }

        return response()->json([
            'message' => "Academic year rolled over to {$targetYear->year_label}",
            'year' => $targetYear->fresh(),
            'archived_students' => $archivedCount,
            'warnings' => $warnings,
        ]);
    }
}
