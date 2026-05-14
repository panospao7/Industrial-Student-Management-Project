<?php

namespace App\Http\Controllers;

use App\Models\StudentTrackPreference;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StudentProfileController extends Controller
{
    /**
     * Return the authenticated student profile plus latest submission metadata.
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user || $user->role !== 'STUDENT') {
            return response()->json([
                'message' => 'Unauthorized. Student access required.',
            ], 403);
        }

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();

        $latestSubmission = $currentYear
            ? StudentTrackPreference::where('user_id', $user->user_id)
                ->where('year_id', $currentYear->year_id)
                ->where('status', 'submitted')
                ->orderByDesc('submitted_at')
                ->first()
            : null;

        return response()->json([
            'data' => [
                'user_id' => $user->user_id,
                'email' => $user->email,
                'first_name' => $user->first_name,
                'last_name' => $user->last_name,
                'role' => $user->role,
                'last_submitted_at' => $latestSubmission?->submitted_at?->toISOString(),
                'current_year' => $currentYear?->year_label,
            ],
        ]);
    }
}
