<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class AdminManagementController extends Controller
{
    /**
     * Get all admins and staff (ADMIN, SUPER_ADMIN, STAFF).
     */
    public function index()
    {
        $users = User::whereIn('role', ['ADMIN', 'SUPER_ADMIN', 'STAFF'])
            ->orderByRaw("FIELD(role, 'SUPER_ADMIN', 'ADMIN', 'STAFF')")
            ->orderBy('email')
            ->get();

        $envAdmins = $this->getEnvAdmins();
        $users->transform(function ($u) use ($envAdmins) {
            $u->setAttribute('is_env_admin', in_array(strtolower($u->email), $envAdmins, true));

            return $u;
        });

        return response()->json([
            'success' => true,
            'data' => $users,
        ]);
    }

    /**
     * Add a user as ADMIN or STAFF. Creates placeholder if user does not exist.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'first_name' => 'required|string|max:255',
            'last_name' => 'required|string|max:255',
            'role' => 'sometimes|in:ADMIN,STAFF',
        ]);

        $role = $validated['role'] ?? 'ADMIN';
        $email = strtolower(trim($validated['email']));

        $user = User::where('email', $email)->first();

        if ($user) {
            if (in_array($user->role, ['ADMIN', 'SUPER_ADMIN', 'STAFF'], true)) {
                return response()->json([
                    'success' => false,
                    'message' => "User is already {$user->role}.",
                ], 400);
            }

            $user->update(['role' => $role]);
            Log::info("AdminManagementController: Promoted user to {$role}", ['email' => $email]);
        } else {
            $user = User::create([
                'email' => $email,
                'first_name' => trim($validated['first_name']),
                'last_name' => trim($validated['last_name']),
                'role' => $role,
                'status' => 'ACTIVE',
            ]);
            Log::info("AdminManagementController: Created new {$role} user", ['email' => $email]);
        }

        $label = $role === 'STAFF' ? 'Staff' : 'Admin';

        return response()->json([
            'success' => true,
            'data' => $user,
            'message' => "{$label} successfully added.",
        ]);
    }

    /**
     * Demote an admin or staff to STUDENT.
     */
    public function destroy(Request $request, $id)
    {
        $user = User::find($id);

        if (! $user || ! in_array($user->role, ['ADMIN', 'SUPER_ADMIN', 'STAFF'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'User not found.',
            ], 404);
        }

        // 1. Current user protection
        if ($user->user_id === $request->user()->user_id) {
            return response()->json([
                'success' => false,
                'message' => 'You cannot remove yourself.',
            ], 403);
        }

        // 2. ENV admin protection
        $envAdmins = $this->getEnvAdmins();
        if (in_array(strtolower($user->email), $envAdmins, true)) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot remove Super Admins configured in environment variables.',
            ], 403);
        }

        // 3. Last admin protection (only for ADMIN/SUPER_ADMIN)
        if (in_array($user->role, ['ADMIN', 'SUPER_ADMIN'], true)) {
            $totalAdmins = User::whereIn('role', ['ADMIN', 'SUPER_ADMIN'])->count();
            if ($totalAdmins <= 1) {
                return response()->json([
                    'success' => false,
                    'message' => 'Cannot remove the last admin from the system.',
                ], 403);
            }
        }

        $oldRole = $user->role;
        $user->update(['role' => 'STUDENT']);
        Log::info("AdminManagementController: Demoted {$oldRole} back to student", ['email' => $user->email]);

        return response()->json([
            'success' => true,
            'message' => 'User successfully removed.',
        ]);
    }

    /**
     * Helper to parse the GOOGLE_ADMIN_EMAILS config.
     */
    private function getEnvAdmins(): array
    {
        return array_filter(array_map(
            'strtolower',
            array_map('trim', explode(',', config('services.google.admin_emails', '')))
        ));
    }
}
