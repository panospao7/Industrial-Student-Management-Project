<?php

namespace App\Http\Controllers;

use App\Mail\GenericTemplateMail;
use App\Models\EmailLog;
use App\Models\EmailTemplate;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class EmailController extends Controller
{
    /**
     * Get all email templates
     */
    public function getTemplates(): JsonResponse
    {
        $templates = EmailTemplate::all();

        return response()->json($templates);
    }

    /**
     * Update an email template
     */
    public function updateTemplate(Request $request, int $templateId): JsonResponse
    {
        $validated = $request->validate([
            'subject' => 'required|string|max:255',
            'body' => 'required|string',
            'is_active' => 'boolean',
        ]);

        $template = EmailTemplate::findOrFail($templateId);
        $template->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Template updated successfully',
            'template' => $template,
        ]);
    }

    /**
     * Get email logs with pagination
     */
    public function getLogs(Request $request): JsonResponse
    {
        $query = EmailLog::query()->orderBy('created_at', 'desc');

        // Filter by template_key
        if ($request->has('template_key') && $request->input('template_key') !== 'all') {
            $query->where('template_key', $request->input('template_key'));
        }

        // Filter by status
        if ($request->has('status') && $request->input('status') !== 'all') {
            $query->where('status', $request->input('status'));
        }

        // Filter by date range
        if ($request->has('from_date')) {
            $query->whereDate('created_at', '>=', $request->input('from_date'));
        }
        if ($request->has('to_date')) {
            $query->whereDate('created_at', '<=', $request->input('to_date'));
        }

        // Search by email or subject
        if ($request->has('search') && ! empty($request->search)) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('recipient_email', 'like', "%{$search}%")
                    ->orWhere('subject', 'like', "%{$search}%")
                    ->orWhere('recipient_name', 'like', "%{$search}%");
            });
        }

        $perPage = $request->get('per_page', 20);
        $logs = $query->paginate($perPage);

        return response()->json($logs);
    }

    /**
     * Send bulk emails to students
     */
    public function sendBulk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'template_key' => 'required|string',
            'student_ids' => 'required|array|min:1',
            'student_ids.*' => 'string', // ULIDs are strings
            'custom_subject' => 'nullable|string|max:255',
            'custom_body' => 'nullable|string',
        ]);

        $template = EmailTemplate::getByKey($validated['template_key']);

        if (! $template && $validated['template_key'] !== 'custom') {
            return response()->json([
                'success' => false,
                'message' => 'Template not found',
            ], 404);
        }

        // Get students
        $students = User::whereIn('user_id', $validated['student_ids'])
            ->where('role', 'STUDENT')
            ->get();

        if ($students->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'No valid students found',
            ], 400);
        }

        $sentCount = 0;
        $failedCount = 0;
        $sentBy = auth()->id() ?? null;

        foreach ($students as $student) {
            try {
                // Prepare placeholders
                $data = [
                    'student_name' => $student->name ?? 'Student',
                    'student_email' => $student->email,
                    'custom_message' => $validated['custom_body'] ?? '',
                ];

                // Use custom subject/body or render template
                if ($validated['template_key'] === 'custom') {
                    $subject = $validated['custom_subject'] ?? 'Message from Track Selection Administration';
                    $body = $validated['custom_body'] ?? '';
                } else {
                    $rendered = $template->render($data);
                    $subject = $validated['custom_subject'] ?? $rendered['subject'];
                    $body = $rendered['body'];
                }

                // Send email
                $mail = new GenericTemplateMail(
                    $subject,
                    $body,
                    $student->name ?? 'Student',
                    $student->email,
                    $validated['template_key']
                );
                $mail->setSentBy($sentBy);

                Mail::to($student->email)->send($mail);

                // Note: Objection token system was removed; token generation is no longer performed here.

                $sentCount++;
            } catch (\Exception $e) {
                Log::error('Failed to send email to '.$student->email.': '.$e->getMessage());

                EmailLog::logEmail(
                    recipientEmail: $student->email,
                    subject: isset($subject) ? $subject : 'Unknown',
                    body: isset($body) ? $body : '',
                    status: 'failed',
                    templateKey: $validated['template_key'],
                    recipientName: $student->name ?? null,
                    sentBy: $sentBy,
                    errorMessage: $e->getMessage()
                );

                $failedCount++;
            }
        }

        return response()->json([
            'success' => true,
            'message' => "Emails processed: {$sentCount} sent, {$failedCount} failed",
            'sent_count' => $sentCount,
            'failed_count' => $failedCount,
        ]);
    }

    /**
     * Preview an email template with placeholder data
     */
    public function preview(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'template_key' => 'required|string',
            'subject' => 'nullable|string',
            'body' => 'nullable|string',
        ]);

        $template = EmailTemplate::getByKey($validated['template_key']);

        // If custom subject/body provided, use them; otherwise use template
        $subject = $validated['subject'] ?? ($template ? $template->subject : '');
        $body = $validated['body'] ?? ($template ? $template->body : '');

        // Sample data for preview
        $sampleData = [
            'student_name' => 'John Doe',
            'student_email' => 'john.doe@example.com',
            'custom_message' => 'This is a sample custom message.',
        ];

        // Replace placeholders
        foreach ($sampleData as $key => $value) {
            $placeholder = '{{'.$key.'}}';
            $subject = str_replace($placeholder, $value, $subject);
            $body = str_replace($placeholder, $value, $body);
        }

        return response()->json([
            'subject' => $subject,
            'body' => $body,
        ]);
    }

    /**
     * Send a single test email
     */
    public function sendTest(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => 'required|email',
            'template_key' => 'required|string',
            'subject' => 'nullable|string',
            'body' => 'nullable|string',
        ]);

        try {
            $template = EmailTemplate::getByKey($validated['template_key']);

            $subject = $validated['subject'] ?? ($template ? $template->subject : 'Test Email');
            $body = $validated['body'] ?? ($template ? $template->body : '<p>This is a test email.</p>');

            // Replace sample placeholders
            $subject = str_replace('{{student_name}}', 'Test User', $subject);
            $body = str_replace('{{student_name}}', 'Test User', $body);

            Mail::to($validated['email'])
                ->send(new GenericTemplateMail(
                    $subject,
                    $body,
                    'Test User',
                    $validated['email'],
                    $validated['template_key']
                ));

            return response()->json([
                'success' => true,
                'message' => 'Test email sent to '.$validated['email'],
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to send test email: '.$e->getMessage());

            return response()->json([
                'success' => false,
                'message' => config('app.debug') ? 'Failed to send test email: '.$e->getMessage() : 'Failed to send test email.',
            ], 500);
        }
    }

    /**
     * Get students for email selection (used by email composer)
     * Uses intake_students.is_active for active/inactive filtering (same as Students tab)
     */
    public function getStudentsForEmail(Request $request): JsonResponse
    {
        // Get current academic year
        $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        if (! $yearId) {
            return response()->json([]);
        }

        // Build query joining users with intake_students
        $query = DB::table('users as u')
            ->join('intake_students as i', 'u.user_id', '=', 'i.user_id')
            ->where('u.role', 'STUDENT')
            ->where('i.year_id', $yearId)
            ->whereNull('i.archived_at');

        // Filter by is_active (default to active only)
        $status = $request->get('status', 'ACTIVE');
        if ($status === 'ACTIVE') {
            $query->where('i.is_active', true);
        } elseif ($status === 'INACTIVE') {
            $query->where('i.is_active', false);
        }
        // If status === 'all', don't filter by is_active

        // Filter by submission status
        $submissionStatus = $request->input('submission_status');
        if ($submissionStatus && $submissionStatus !== 'all') {
            if ($submissionStatus === 'submitted') {
                $query->whereExists(function ($q) use ($yearId) {
                    $q->select(DB::raw(1))
                        ->from('student_track_preferences')
                        ->whereColumn('student_track_preferences.user_id', 'u.user_id')
                        ->where('student_track_preferences.year_id', $yearId)
                        ->where('student_track_preferences.status', 'submitted');
                });
            } elseif ($submissionStatus === 'not_submitted') {
                $query->whereNotExists(function ($q) use ($yearId) {
                    $q->select(DB::raw(1))
                        ->from('student_track_preferences')
                        ->whereColumn('student_track_preferences.user_id', 'u.user_id')
                        ->where('student_track_preferences.year_id', $yearId)
                        ->where('student_track_preferences.status', 'submitted');
                });
            }
        }

        // Filter by track
        $trackId = $request->input('track_id');
        if ($trackId) {
            $query->whereExists(function ($q) use ($trackId, $yearId) {
                $q->select(DB::raw(1))
                    ->from('student_track_preferences')
                    ->whereColumn('student_track_preferences.user_id', 'u.user_id')
                    ->where('student_track_preferences.year_id', $yearId)
                    ->where('student_track_preferences.track_id', $trackId);
            });
        }

        // Filter by module
        $moduleId = $request->input('module_id');
        if ($moduleId) {
            $query->whereExists(function ($q) use ($moduleId, $yearId) {
                $q->select(DB::raw(1))
                    ->from('student_module_preferences')
                    ->whereColumn('student_module_preferences.user_id', 'u.user_id')
                    ->where('student_module_preferences.year_id', $yearId)
                    ->where('student_module_preferences.module_id', $moduleId);
            });
        }

        // Search
        if ($request->has('search') && ! empty($request->search)) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('u.first_name', 'like', "%{$search}%")
                    ->orWhere('u.last_name', 'like', "%{$search}%")
                    ->orWhere('u.email', 'like', "%{$search}%");
            });
        }

        $students = $query->select(
            'u.user_id',
            'u.first_name',
            'u.last_name',
            'u.email',
            'i.is_active'
        )->get();

        // Transform to include computed 'name' attribute
        $students->transform(function ($student) {
            $student->name = $student->first_name.' '.$student->last_name;
            $student->status = $student->is_active ? 'ACTIVE' : 'INACTIVE';

            return $student;
        });

        return response()->json($students);
    }
}
