<?php

namespace App\Services;

use App\Mail\GenericTemplateMail;
use App\Models\EmailTemplate;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/**
 * Handles automatic enrollment form open/close based on configured dates.
 * Can be triggered by: GET enrollment-status, Artisan schedule, or student preference load.
 */
class EnrollmentAutoTransitionService
{
    /**
     * Perform automatic enrollment status transitions based on dates.
     * Uses per-transition "fired" flags so each auto-transition runs at most once per scheduled date.
     */
    public static function performAutoTransitions(): void
    {
        $status = DB::table('system_configuration')->where('config_key', 'enrollment_status')->value('config_value');
        $startDate = DB::table('system_configuration')->where('config_key', 'enrollment_start_date')->value('config_value');
        $deadline = DB::table('system_configuration')->where('config_key', 'enrollment_deadline')->value('config_value');

        $autoOpenFired = DB::table('system_configuration')->where('config_key', 'enrollment_auto_open_fired')->value('config_value');
        $autoCloseFired = DB::table('system_configuration')->where('config_key', 'enrollment_auto_close_fired')->value('config_value');

        $now = now();

        // 1. Auto-Open: form is closed, start_date has arrived, deadline hasn't passed yet
        if ($status !== 'closed') {
            Log::debug('Enrollment auto-open: skipped (status is not closed)', ['status' => $status]);
        } elseif (! $startDate || trim($startDate) === '') {
            Log::debug('Enrollment auto-open: skipped (no start_date configured)');
        } else {
            try {
                $start = Carbon::parse($startDate);
                $deadlineParsed = ($deadline && trim($deadline) !== '') ? Carbon::parse($deadline) : null;
                $withinWindow = $now->greaterThanOrEqualTo($start)
                    && (! $deadlineParsed || $now->lessThan($deadlineParsed));

                $alreadyFiredForThisDate = $autoOpenFired && trim((string) $autoOpenFired) !== ''
                    && Carbon::parse($autoOpenFired)->greaterThanOrEqualTo($start);

                Log::debug('Enrollment auto-open check', [
                    'now' => $now->toDateTimeString(),
                    'start_date_raw' => $startDate,
                    'start_parsed' => $start->toDateTimeString(),
                    'deadline_raw' => $deadline,
                    'within_window' => $withinWindow,
                    'already_fired' => $alreadyFiredForThisDate,
                    'auto_open_fired' => $autoOpenFired,
                ]);

                if ($withinWindow && ! $alreadyFiredForThisDate) {
                    Log::info('Enrollment auto-open: firing', ['now' => $now->toDateTimeString()]);
                    self::persistStatusChange('open');
                    self::setConfigValue('enrollment_auto_open_fired', $now->toDateTimeString());
                    self::sendFormOpenedEmails();
                }
            } catch (\Exception $e) {
                Log::warning('Enrollment auto-open: parse error', ['error' => $e->getMessage(), 'start_date' => $startDate]);
            }
        }

        // 2. Auto-Close: form is open, deadline has passed
        // Re-read status in case auto-open just fired above
        $currentStatus = DB::table('system_configuration')->where('config_key', 'enrollment_status')->value('config_value');
        if ($currentStatus === 'open' && $deadline && trim($deadline) !== '') {
            try {
                $end = Carbon::parse($deadline);

                $alreadyFiredForThisDate = $autoCloseFired && trim((string) $autoCloseFired) !== ''
                    && Carbon::parse($autoCloseFired)->greaterThanOrEqualTo($end);

                if ($now->greaterThanOrEqualTo($end) && ! $alreadyFiredForThisDate) {
                    Log::info('Enrollment auto-close: firing', ['now' => $now->toDateTimeString()]);
                    self::persistStatusChange('closed');
                    self::setConfigValue('enrollment_auto_close_fired', $now->toDateTimeString());
                    self::sendFormClosedEmails();
                }
            } catch (\Exception $e) {
                Log::warning('Enrollment auto-close: parse error', ['error' => $e->getMessage(), 'deadline' => $deadline]);
            }
        }
    }

    /**
     * Return diagnostic info for debugging auto open/close (admin only).
     */
    public static function getDebugInfo(): array
    {
        $status = DB::table('system_configuration')->where('config_key', 'enrollment_status')->value('config_value');
        $startDateRaw = DB::table('system_configuration')->where('config_key', 'enrollment_start_date')->value('config_value');
        $deadlineRaw = DB::table('system_configuration')->where('config_key', 'enrollment_deadline')->value('config_value');
        $autoOpenFired = DB::table('system_configuration')->where('config_key', 'enrollment_auto_open_fired')->value('config_value');
        $autoCloseFired = DB::table('system_configuration')->where('config_key', 'enrollment_auto_close_fired')->value('config_value');

        $now = now();
        $startParsed = null;
        $deadlineParsed = null;
        $autoOpenWouldFire = false;
        $autoOpenSkipReason = null;
        $autoCloseWouldFire = false;

        if ($startDateRaw && trim($startDateRaw) !== '') {
            try {
                $startParsed = Carbon::parse($startDateRaw);
                $deadlineParsed = ($deadlineRaw && trim($deadlineRaw) !== '') ? Carbon::parse($deadlineRaw) : null;
                $withinWindow = $now->greaterThanOrEqualTo($startParsed)
                    && (! $deadlineParsed || $now->lessThan($deadlineParsed));
                $alreadyFired = $autoOpenFired && trim((string) $autoOpenFired) !== ''
                    && Carbon::parse($autoOpenFired)->greaterThanOrEqualTo($startParsed);

                if ($status !== 'closed') {
                    $autoOpenSkipReason = 'status is not closed (current: '.$status.')';
                } elseif (! $withinWindow) {
                    $autoOpenSkipReason = 'not within window (now >= start? '.($now->greaterThanOrEqualTo($startParsed) ? 'yes' : 'no')
                        .', now < deadline? '.($deadlineParsed ? ($now->lessThan($deadlineParsed) ? 'yes' : 'no') : 'n/a').')';
                } elseif ($alreadyFired) {
                    $autoOpenSkipReason = 'already fired for this date (auto_open_fired='.$autoOpenFired.')';
                } else {
                    $autoOpenWouldFire = true;
                }
            } catch (\Exception $e) {
                $autoOpenSkipReason = 'parse error: '.$e->getMessage();
            }
        } else {
            $autoOpenSkipReason = 'no start_date configured';
        }

        if ($deadlineRaw && trim($deadlineRaw) !== '' && $status === 'open') {
            try {
                $end = Carbon::parse($deadlineRaw);
                $alreadyFired = $autoCloseFired && trim((string) $autoCloseFired) !== ''
                    && Carbon::parse($autoCloseFired)->greaterThanOrEqualTo($end);
                $autoCloseWouldFire = $now->greaterThanOrEqualTo($end) && ! $alreadyFired;
            } catch (\Exception $e) {
                // ignore
            }
        }

        return [
            'server_now' => $now->toDateTimeString(),
            'server_timezone' => config('app.timezone'),
            'status' => $status,
            'start_date_raw' => $startDateRaw,
            'start_date_parsed' => $startParsed?->toDateTimeString(),
            'deadline_raw' => $deadlineRaw,
            'deadline_parsed' => $deadlineParsed?->toDateTimeString(),
            'auto_open_fired' => $autoOpenFired,
            'auto_close_fired' => $autoCloseFired,
            'auto_open_would_fire' => $autoOpenWouldFire,
            'auto_open_skip_reason' => $autoOpenSkipReason,
            'auto_close_would_fire' => $autoCloseWouldFire,
            'scheduler_note' => 'Run "php artisan schedule:run" every minute via cron for auto-transitions when no one visits.',
        ];
    }

    /**
     * Send form_opened emails to all active students when notify_on_auto_open is enabled.
     */
    private static function sendFormOpenedEmails(): void
    {
        $notify = DB::table('system_configuration')
            ->where('config_key', 'enrollment_notify_on_auto_open')
            ->value('config_value');
        if (! $notify || ($notify !== '1' && $notify !== 'true')) {
            return;
        }
        self::sendStatusEmails('form_opened');
    }

    /**
     * Send form_closed emails to all active students when auto-transition notifications are enabled.
     * Uses the same notify_on_auto_open toggle that controls all auto-transition emails.
     */
    private static function sendFormClosedEmails(): void
    {
        $notify = DB::table('system_configuration')
            ->where('config_key', 'enrollment_notify_on_auto_open')
            ->value('config_value');
        if (! $notify || ($notify !== '1' && $notify !== 'true')) {
            return;
        }
        self::sendStatusEmails('form_closed');
    }

    private static function sendStatusEmails(string $templateKey): void
    {
        $template = EmailTemplate::getByKey($templateKey);
        if (! $template || ! $template->is_active) {
            return;
        }
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');
        if (! $yearId) {
            return;
        }
        $students = DB::table('users as u')
            ->join('intake_students as i', 'u.user_id', '=', 'i.user_id')
            ->where('u.role', 'STUDENT')
            ->where('i.year_id', $yearId)
            ->where('i.is_active', true)
            ->whereNull('i.archived_at')
            ->select('u.user_id', 'u.email', 'u.first_name', 'u.last_name')
            ->get();

        foreach ($students as $student) {
            try {
                $data = [
                    'student_name' => trim(($student->first_name ?? '').' '.($student->last_name ?? '')) ?: 'Student',
                    'student_email' => $student->email,
                ];
                $rendered = $template->render($data);
                Mail::to($student->email)->send(new GenericTemplateMail(
                    $rendered['subject'],
                    $rendered['body'],
                    $data['student_name'],
                    $student->email,
                    $templateKey
                ));
            } catch (\Exception $e) {
                Log::error("Failed to send {$templateKey} email to {$student->email}: ".$e->getMessage());
            }
        }
    }

    private static function setConfigValue(string $key, ?string $value): void
    {
        $exists = DB::table('system_configuration')->where('config_key', $key)->exists();
        if ($exists) {
            DB::table('system_configuration')->where('config_key', $key)->update(['config_value' => $value]);
        } else {
            DB::table('system_configuration')->insert(['config_key' => $key, 'config_value' => $value]);
        }
    }

    private static function persistStatusChange(string $status): void
    {
        DB::beginTransaction();
        try {
            DB::table('system_configuration')
                ->where('config_key', 'enrollment_status')
                ->update(['config_value' => $status]);

            DB::table('system_configuration')
                ->where('config_key', 'enrollment_status_updated_at')
                ->update(['config_value' => now()->toDateTimeString()]);

            if ($status === 'closed') {
                DB::table('system_configuration')
                    ->where('config_key', 'enrollment_closed_at')
                    ->update(['config_value' => now()->toDateTimeString()]);
            } else {
                DB::table('system_configuration')
                    ->where('config_key', 'enrollment_closed_at')
                    ->update(['config_value' => null]);
            }

            DB::table('academic_years')
                ->where('is_current', true)
                ->update(['selection_open' => ($status === 'open')]);

            DB::commit();
        } catch (\Exception $e) {
            DB::rollBack();
            throw $e;
        }
    }
}
