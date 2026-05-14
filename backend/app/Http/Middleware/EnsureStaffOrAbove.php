<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Allows STAFF, ADMIN, or SUPER_ADMIN. Blocks STUDENT and unauthenticated users.
 */
class EnsureStaffOrAbove
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $allowed = in_array($user->role, ['STAFF', 'ADMIN', 'SUPER_ADMIN'], true);

        if (! $allowed) {
            return response()->json([
                'message' => 'Forbidden. Staff or admin access required.',
            ], 403);
        }

        return $next($request);
    }
}
