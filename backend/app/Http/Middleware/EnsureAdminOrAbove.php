<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Allows ADMIN or SUPER_ADMIN. Blocks STAFF, STUDENT, and unauthenticated users.
 * Use for write operations (POST, PUT, PATCH, DELETE).
 */
class EnsureAdminOrAbove
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $allowed = in_array($user->role, ['ADMIN', 'SUPER_ADMIN'], true);

        if (! $allowed) {
            return response()->json([
                'message' => 'Forbidden. Admin access required.',
            ], 403);
        }

        return $next($request);
    }
}
