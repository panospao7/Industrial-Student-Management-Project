<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Determines whether the enrollment form is open for a specific user.
 *
 * Form is CLOSED when:
 * - intake_students.form_closed_until is set and in the future (per-student close override)
 *
 * Form is OPEN when:
 * - Global selection_open is true (and no form_closed_until override), OR
 * - intake_students.form_open_until is set and in the future (per-student open override when global is closed)
 */
class FormAccessService
{
    /**
     * Check if the form is open for the given user.
     */
    public static function isFormOpenForUser(string $userId): bool
    {
        $currentYear = DB::table('academic_years')->where('is_current', true)->first();
        if (! $currentYear) {
            return false;
        }

        $intake = DB::table('intake_students')
            ->where('user_id', $userId)
            ->where('year_id', $currentYear->year_id)
            ->first();

        if (! $intake) {
            return false;
        }

        // Per-student close override: form closed for this user regardless of global state
        $formClosedUntil = $intake->form_closed_until ?? null;
        if ($formClosedUntil) {
            try {
                if (Carbon::parse($formClosedUntil)->isFuture()) {
                    return false;
                }
            } catch (\Exception $e) {
                // Invalid date format — log warning, fall through to global check
                Log::warning('Invalid form_closed_until date for user', [
                    'user_id' => $userId,
                    'form_closed_until' => $formClosedUntil,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        // Global form open
        if ($currentYear->selection_open) {
            return true;
        }

        // Per-student open override: form_open_until in the future (when global is closed)
        $formOpenUntil = $intake->form_open_until ?? null;
        if (! $formOpenUntil) {
            return false;
        }

        try {
            return Carbon::parse($formOpenUntil)->isFuture();
        } catch (\Exception $e) {
            return false;
        }
    }
}
