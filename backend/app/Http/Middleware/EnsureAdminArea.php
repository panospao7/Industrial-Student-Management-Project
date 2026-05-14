<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin area access: STAFF can read (GET/HEAD), ADMIN and SUPER_ADMIN can read and write.
 * Blocks STUDENT and unauthenticated users.
 */
class EnsureAdminArea
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $allowedRoles = ['STAFF', 'ADMIN', 'SUPER_ADMIN'];
        if (! in_array($user->role, $allowedRoles, true)) {
            return response()->json([
                'message' => 'Forbidden. Staff or admin access required.',
            ], 403);
        }

        // Staff: read-only (GET, HEAD). Write methods require Admin or Super Admin.
        if (in_array($request->method(), ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
            if (! in_array($user->role, ['ADMIN', 'SUPER_ADMIN'], true)) {
                return response()->json([
                    'message' => 'Forbidden. Admin access required for this action.',
                ], 403);
            }
        }

        return $next($request);
    }
}
