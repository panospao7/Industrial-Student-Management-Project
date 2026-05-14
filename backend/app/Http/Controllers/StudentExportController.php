<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class StudentExportController extends Controller
{
    /**
     * Export students data to CSV
     */
    public function export(Request $request): \Symfony\Component\HttpFoundation\Response
    {
        try {
            // Get current academic year
            $currentYear = DB::table('academic_years')->where('is_current', true)->first();

            if (! $currentYear) {
                return response()->json(['message' => 'No active academic year found'], 404);
            }

            // Get all students (no pagination for export)
            $students = DB::table('intake_students')
                ->leftJoin('users', 'intake_students.user_id', '=', 'users.user_id')
                ->where('intake_students.year_id', $currentYear->year_id)
                ->whereNotNull('users.user_id')
                ->select(
                    'users.user_id',
                    'users.registration_number',
                    'users.first_name',
                    'users.last_name',
                    'users.email',
                    'intake_students.enrollment_completed_at',
                    'intake_students.is_active'
                )
                ->get();

            // Fetch track and module selections (submitted only, scoped to current year)
            $trackSelections = DB::table('student_track_preferences')
                ->join('tracks', 'student_track_preferences.track_id', '=', 'tracks.track_id')
                ->whereIn('student_track_preferences.user_id', $students->pluck('user_id'))
                ->where('student_track_preferences.year_id', $currentYear->year_id)
                ->where('student_track_preferences.status', 'submitted')
                ->select(
                    'student_track_preferences.user_id',
                    'tracks.track_name',
                    'student_track_preferences.preference_rank'
                )
                ->get()
                ->groupBy('user_id');

            $moduleSelections = DB::table('student_module_preferences')
                ->join('modules', 'student_module_preferences.module_id', '=', 'modules.module_id')
                ->whereIn('student_module_preferences.user_id', $students->pluck('user_id'))
                ->where('student_module_preferences.year_id', $currentYear->year_id)
                ->where('student_module_preferences.status', 'submitted')
                ->select(
                    'student_module_preferences.user_id',
                    'modules.module_code',
                    'modules.module_name'
                )
                ->get()
                ->groupBy('user_id');

            // Generate CSV
            $filename = 'students_export_'.date('Y-m-d_His').'.csv';
            $headers = [
                'Content-Type' => 'text/csv',
                'Content-Disposition' => "attachment; filename=\"{$filename}\"",
                'Cache-Control' => 'no-store, no-cache, must-revalidate',
                'Pragma' => 'no-cache',
            ];

            $callback = function () use ($students, $trackSelections, $moduleSelections) {
                $file = fopen('php://output', 'w');

                // CSV Headers
                fputcsv($file, [
                    'Registration Number',
                    'First Name',
                    'Last Name',
                    'Email',
                    'Primary Track',
                    'Secondary Track',
                    'Modules Selected',
                    'Enrollment Date',
                    'Status',
                ]);

                // CSV Data
                foreach ($students as $student) {
                    $tracks = $trackSelections->get($student->user_id) ?? collect();
                    $primaryTrack = $tracks->firstWhere('preference_rank', 1);
                    $secondaryTrack = $tracks->firstWhere('preference_rank', 2);
                    $modules = $moduleSelections->get($student->user_id) ?? collect();

                    $moduleNames = $modules->pluck('module_name')->join('; ');

                    fputcsv($file, [
                        $student->registration_number ?? '',
                        $student->first_name ?? '',
                        $student->last_name ?? '',
                        $student->email ?? '',
                        $primaryTrack ? $primaryTrack->track_name : 'N/A',
                        $secondaryTrack ? $secondaryTrack->track_name : 'N/A',
                        $moduleNames,
                        $student->enrollment_completed_at ? date('Y-m-d', strtotime($student->enrollment_completed_at)) : '',
                        $student->is_active ? 'Active' : 'Inactive',
                    ]);
                }

                fclose($file);
            };

            return response()->stream($callback, 200, $headers);

        } catch (\Exception $e) {
            Log::error('Error exporting students: '.$e->getMessage());

            return response()->json(['message' => config('app.debug') ? 'Error exporting students: '.$e->getMessage() : 'Error exporting students.'], 500);
        }
    }
}
