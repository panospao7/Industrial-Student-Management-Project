<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Allows SUPER_ADMIN only. Also allows env-configured admins (GOOGLE_ADMIN_EMAILS)
 * who may still have role ADMIN in DB until next login.
 */
class EnsureSuperAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $isSuperAdmin = $user->role === 'SUPER_ADMIN' || $this->isEnvAdmin($user);

        if (! $isSuperAdmin) {
            return response()->json([
                'message' => 'Forbidden. Super admin access required.',
            ], 403);
        }

        return $next($request);
    }

    private function isEnvAdmin($user): bool
    {
        if (! $user || ! $user->email) {
            return false;
        }
        $emails = array_filter(array_map(
            'strtolower',
            array_map('trim', explode(',', config('services.google.admin_emails', '')))
        ));

        return in_array(strtolower($user->email), $emails, true);
    }
}
