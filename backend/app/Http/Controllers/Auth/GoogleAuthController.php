<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Laravel\Socialite\Facades\Socialite;

class GoogleAuthController extends Controller
{
    /**
     * Redirect to Google OAuth.
     */
    public function redirect()
    {
        return Socialite::driver('google')->redirect();
    }

    /**
     * Handle Google OAuth callback.
     *
     * Authorization logic:
     * - If email exists in intake_students: create/login as STUDENT
     * - If email is in admin list (env): create/login as ADMIN
     * - Otherwise (Option B): create user with status PENDING
     */
    public function callback()
    {
        try {
            // For local development, bypass SSL verification
            // In production, remove this or set verify to true
            /** @var \Laravel\Socialite\Two\GoogleProvider $driver */
            $driver = Socialite::driver('google');

            if (config('app.env') === 'local') {
                $driver->setHttpClient(new \GuzzleHttp\Client([
                    'verify' => false,
                ]));
            }

            $googleUser = $driver->stateless()->user();
            $email = strtolower($googleUser->getEmail());

            // Check authorization sources
            $intakeStudent = $this->findIntakeStudent($email);

            // Fetch existing user to see if they were given ADMIN/STAFF role via the UI
            $user = User::where('email', $email)->first();
            $isDbAdmin = ($user && in_array($user->role, ['ADMIN', 'SUPER_ADMIN'], true));
            $isDbStaff = ($user && $user->role === 'STAFF');
            $isEnvAdmin = $this->isAdminEmail($email);

            // Env admins are always SUPER_ADMIN; DB admins stay ADMIN; staff stay STAFF
            if ($isEnvAdmin) {
                $role = 'SUPER_ADMIN';
                $status = 'ACTIVE';
            } elseif ($isDbAdmin) {
                $role = $user->role; // Keep ADMIN or SUPER_ADMIN
                $status = 'ACTIVE';
            } elseif ($isDbStaff) {
                $role = 'STAFF';
                $status = 'ACTIVE';
            } elseif ($intakeStudent) {
                $role = 'STUDENT';
                $status = 'ACTIVE';
            } else {
                // BLOCK: Email not in intake_students and not an admin
                Log::warning('Google Auth: Unregistered user attempted login', ['email' => $email]);

                return redirect($this->getFrontendUrl().'/login?error=not_registered');
            }

            // Find or create user
            $user = User::where('email', $email)->first();

            if (! $user) {
                $user = User::create([
                    'email' => $email,
                    'first_name' => $googleUser->user['given_name'] ?? '',
                    'last_name' => $googleUser->user['family_name'] ?? '',
                    'google_id' => $googleUser->getId(),
                    'avatar' => $googleUser->getAvatar(),
                    'role' => $role,
                    'status' => $status,
                ]);

                // Link to intake_students if applicable
                if ($intakeStudent && ! $intakeStudent->user_id) {
                    DB::table('intake_students')
                        ->where('intake_id', $intakeStudent->intake_id)
                        ->update([
                            'user_id' => $user->user_id,
                            'first_login_at' => now(),
                        ]);
                }

                Log::info('Google Auth: Created new user', [
                    'email' => $email,
                    'role' => $role,
                    'status' => $status,
                    'from_intake' => (bool) $intakeStudent,
                ]);
            } else {
                // Update existing user with Google info if needed
                $updates = [];

                if (! $user->google_id) {
                    $updates['google_id'] = $googleUser->getId();
                }

                if ($googleUser->getAvatar() && $googleUser->getAvatar() !== $user->avatar) {
                    $updates['avatar'] = $googleUser->getAvatar();
                }

                // Update role: env admins get SUPER_ADMIN on login
                if ($isEnvAdmin && $user->role !== 'SUPER_ADMIN') {
                    $updates['role'] = 'SUPER_ADMIN';
                }

                // Link to intake if not already linked
                if ($intakeStudent && ! $intakeStudent->user_id) {
                    DB::table('intake_students')
                        ->where('intake_id', $intakeStudent->intake_id)
                        ->update([
                            'user_id' => $user->user_id,
                            'first_login_at' => now(),
                        ]);
                }

                if (! empty($updates)) {
                    $user->update($updates);
                }

                // Update last_login timestamp
                $user->update(['last_login' => now()]);
            }

            // Check if user is allowed to login (not suspended)
            if ($user->status === 'SUSPENDED') {
                Log::warning('Google Auth: Suspended user attempted login', ['email' => $email]);

                return redirect($this->getFrontendUrl().'/login?error=account_suspended');
            }

            // Create API token (session-based login not needed for SPA + token auth)
            $token = $user->createToken('auth_token')->plainTextToken;

            // Redirect to frontend with token
            $redirectUrl = $this->getFrontendUrl().'/auth/callback?token='.$token;

            Log::info('Google Auth: Successful login', [
                'email' => $email,
                'redirect' => $redirectUrl,
            ]);

            return redirect($redirectUrl);

        } catch (\Exception $e) {
            Log::error('Google Auth failed: '.$e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);

            return redirect($this->getFrontendUrl().'/login?error=google_auth_failed');
        }
    }

    /**
     * Logout - revoke current token.
     */
    public function logout(Request $request)
    {
        /** @var \Laravel\Sanctum\PersonalAccessToken $token */
        $token = $request->user()->currentAccessToken();
        $token->delete();

        return response()->json(['message' => 'Logged out successfully']);
    }

    /**
     * Check if email exists in intake_students table.
     */
    private function findIntakeStudent(string $email): ?object
    {
        return DB::table('intake_students')
            ->where('email_canonical', strtolower(trim($email)))
            ->whereNull('archived_at')
            ->first();
    }

    /**
     * Check if email is in admin list (from config).
     */
    private function isAdminEmail(string $email): bool
    {
        $adminEmails = array_filter(array_map(
            'strtolower',
            array_map('trim', explode(',', config('services.google.admin_emails', '')))
        ));

        return in_array(strtolower($email), $adminEmails, true);
    }

    /**
     * Get frontend URL from config.
     */
    private function getFrontendUrl(): string
    {
        return rtrim(config('app.frontend_url', 'http://localhost:3000'), '/');
    }
}
