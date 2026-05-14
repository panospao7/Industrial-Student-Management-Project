<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Ensures that students accessing the student page/form are active and not archived.
 * Admins bypass this check (e.g. for preview).
 *
 * Blocks access when:
 * - Student is not in current year intake
 * - Student is inactive (is_active = false)
 * - Student is archived (archived_at is not null)
 */
class EnsureActiveStudent
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        // Staff and admins can access (e.g. for preview)
        if (in_array($user->role, ['STAFF', 'ADMIN', 'SUPER_ADMIN'], true)) {
            return $next($request);
        }

        // Only students need the intake check
        if ($user->role !== 'STUDENT') {
            return response()->json([
                'message' => 'Unauthorized. Student access required.',
            ], 403);
        }

        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        if (! $currentYear) {
            return response()->json([
                'message' => 'No active academic year. Please try again later.',
            ], 503);
        }

        $intake = DB::table('intake_students')
            ->where('user_id', $user->user_id)
            ->where('year_id', $currentYear->year_id)
            ->first();

        if (! $intake) {
            return response()->json([
                'message' => 'You are not in the current year intake. Please contact your administrator.',
            ], 403);
        }

        if (! $intake->is_active) {
            return response()->json([
                'message' => 'Your access has been suspended. Please contact your administrator if you believe this is an error.',
            ], 403);
        }

        if ($intake->archived_at !== null) {
            return response()->json([
                'message' => 'Your access has been suspended. Please contact your administrator if you believe this is an error.',
            ], 403);
        }

        return $next($request);
    }
}
