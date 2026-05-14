<?php

use App\Http\Controllers\AcademicYearController;
use App\Http\Controllers\ActivityLogController;
use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\Auth\GoogleAuthController;
use App\Http\Controllers\CurriculumController;
use App\Http\Controllers\EmailController;
use App\Http\Controllers\FormConfigurationController;
use App\Http\Controllers\ModuleController;
use App\Http\Controllers\NoteController;
use App\Http\Controllers\StatisticsController;
use App\Http\Controllers\StudentController;
use App\Http\Controllers\StudentPreferenceController;
use App\Http\Controllers\TrackController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

// Authentication Routes (need 'web' middleware for session support in OAuth)
Route::middleware('web')->group(function () {
    Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect']);
    Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback']);
});
Route::post('/auth/logout', [GoogleAuthController::class, 'logout'])->middleware('auth:sanctum');

// User Route
Route::middleware('auth:sanctum')->get('/user', function (Request $request) {
    return $request->user();
});

// Student Routes (for authenticated students; inactive/archived students are blocked)
Route::middleware(['auth:sanctum', 'activeStudent'])->group(function () {
    Route::get('student/preferences', [StudentPreferenceController::class, 'index']);
    Route::post('student/preferences', [StudentPreferenceController::class, 'store']);
    Route::delete('student/preferences', [StudentPreferenceController::class, 'destroy']);
    Route::get('student/me', [\App\Http\Controllers\StudentProfileController::class, 'me']);
    Route::get('student/common-modules', [FormConfigurationController::class, 'getCommonModules']);
    // Read-only tracks list for student track selection
    Route::get('student/tracks', [TrackController::class, 'index']);

    // Enrollment status (read-only for students, needed for dashboard banners)
    Route::get('analytics/enrollment-status', [AnalyticsController::class, 'getEnrollmentStatus']);
});

// Admin Routes (protected by auth:sanctum + adminArea: Staff read-only, Admin+ read-write)
Route::middleware(['auth:sanctum', 'adminArea'])->group(function () {
    // Track archive/restore (placed before apiResource to avoid {id} conflict)
    Route::get('tracks/archived', [TrackController::class, 'archived']);
    Route::post('tracks/{id}/restore', [TrackController::class, 'restore']);

    // Track Management
    Route::apiResource('tracks', TrackController::class);
    Route::get('tracks/{track}/modules', [ModuleController::class, 'getTrackModules']);

    // Module archive/restore (placed before CRUD to avoid {id} conflict)
    Route::get('modules/archived', [ModuleController::class, 'archived']);
    Route::post('modules/{id}/restore', [ModuleController::class, 'restore']);

    // Module Management
    Route::get('modules', [ModuleController::class, 'index']);
    Route::post('modules', [ModuleController::class, 'store']);
    Route::get('modules/{module}', [ModuleController::class, 'show']);
    Route::put('modules/{module}', [ModuleController::class, 'update']);
    Route::delete('modules/{module}', [ModuleController::class, 'destroy']);

    // Statistics Routes
    Route::get('statistics/overview', [StatisticsController::class, 'overview']);
    Route::get('statistics/yoy-comparison', [StatisticsController::class, 'yoyComparison']);

    // Form Configuration Routes
    Route::prefix('admin/form-config')->group(function () {
        Route::get('status', [FormConfigurationController::class, 'getFormStatus']);
        Route::put('status', [FormConfigurationController::class, 'toggleFormStatus']);
        Route::get('all-tracks', [FormConfigurationController::class, 'getAllTrackConfigs']);
        Route::get('tracks/{id}', [FormConfigurationController::class, 'getTrackConfig']);
        Route::put('tracks/{id}/draft', [FormConfigurationController::class, 'updateTrackDraft']);
        Route::post('tracks/{id}/publish', [FormConfigurationController::class, 'publishTrack']);
        Route::delete('tracks/{id}/draft', [FormConfigurationController::class, 'discardDraft']);
        Route::get('validate-for-open', [FormConfigurationController::class, 'validateForOpen']);
        Route::get('common-modules', [FormConfigurationController::class, 'getCommonModules']);
        Route::put('common-modules/{id}', [FormConfigurationController::class, 'updateCommonModule']);
        Route::put('tracks/{id}/selection-rule', [FormConfigurationController::class, 'updateSelectionRule']);
    });

    // Curriculum Planner Routes
    Route::prefix('admin/curriculum')->group(function () {
        Route::get('plan', [CurriculumController::class, 'getPlan']);
        Route::put('plan', [CurriculumController::class, 'updatePlan']);
        Route::post('validate', [CurriculumController::class, 'validatePlan']);
    });

    // Student Management Routes
    Route::get('students', [StudentController::class, 'index']);
    Route::get('students/export', [\App\Http\Controllers\StudentExportController::class, 'export'])->middleware('throttle:10,1');
    Route::post('students/bulk-action', [StudentController::class, 'bulkAction']);
    Route::post('students/open-form-bulk', [StudentController::class, 'openFormBulk']);
    Route::post('students/close-form-bulk', [StudentController::class, 'closeFormBulk']);
    Route::delete('students/{userId}', [StudentController::class, 'destroy']);
    Route::patch('students/{userId}/toggle-active', [StudentController::class, 'toggleActive']);
    Route::post('students/import', [\App\Http\Controllers\StudentImportController::class, 'import']);
    Route::post('students/manual', [\App\Http\Controllers\StudentImportController::class, 'manualImport']);
    Route::get('students/archive', [\App\Http\Controllers\StudentArchiveController::class, 'archive']);
    Route::post('students/{userId}/restore', [\App\Http\Controllers\StudentArchiveController::class, 'restore']);
    Route::get('students/{userId}/compatibility', [StudentController::class, 'checkCompatibility']);
    Route::post('students/{userId}/preferences', [StudentController::class, 'adminOverridePreferences']);
    Route::patch('students/{userId}/profile', [StudentController::class, 'updateProfile']);
    Route::post('students/{userId}/open-form', [StudentController::class, 'openForm']);
    Route::post('students/{userId}/close-form', [StudentController::class, 'closeForm']);
    Route::post('students/reset-submissions', [StudentController::class, 'resetSubmissions']);

    // Activity logs routes
    Route::get('activity-logs', [ActivityLogController::class, 'index']);
    Route::get('activity-logs/actions', [ActivityLogController::class, 'getActions']);
    Route::get('students/{userId}/activity-logs', [StudentController::class, 'getActivityLogs']);
    Route::get('tracks/{trackId}/activity-logs', [TrackController::class, 'getActivityLogs']);
    Route::get('modules/{moduleId}/activity-logs', [ModuleController::class, 'getActivityLogs']);

    // Universal notes routes
    Route::get('notes', [NoteController::class, 'index']);
    Route::get('notes/categories', [NoteController::class, 'getCategories']);
    Route::get('notes/tags', [NoteController::class, 'getTags']);
    Route::get('notes/{entityType}/{entityId}', [NoteController::class, 'getEntityNotes']);
    Route::post('notes', [NoteController::class, 'store']);
    Route::put('notes/{noteId}', [NoteController::class, 'update']);
    Route::delete('notes/{noteId}', [NoteController::class, 'destroy']);

    // Legacy student notes routes (for backward compatibility)
    Route::get('students/{userId}/notes', function (Request $request, $userId) {
        return app(NoteController::class)->getEntityNotes($request, 'student', $userId);
    });
    Route::post('students/{userId}/notes', function (Request $request, $userId) {
        $request->merge(['entity_type' => 'student', 'entity_id' => $userId]);

        return app(NoteController::class)->store($request);
    });
    Route::put('students/{userId}/notes/{noteId}', function (Request $request, $noteId) {
        return app(NoteController::class)->update($request, $noteId);
    });
    Route::delete('students/{userId}/notes/{noteId}', function (Request $request, $noteId) {
        return app(NoteController::class)->destroy($request, $noteId);
    });

    // Analytics Routes
    Route::put('analytics/enrollment-status', [AnalyticsController::class, 'updateEnrollmentStatus']);
    Route::post('analytics/send-deadline-reminders', [AnalyticsController::class, 'sendDeadlineReminders']);
    Route::get('analytics/missing-submissions', [AnalyticsController::class, 'getMissingSubmissions']);
    Route::get('analytics/low-enrollment', [AnalyticsController::class, 'getLowEnrollment']);
    Route::get('analytics/tracks/{id}/students', [AnalyticsController::class, 'getStudentsForTrack']);
    Route::get('analytics/modules/{id}/students', [AnalyticsController::class, 'getStudentsForModule']);

    // Email System Routes
    Route::prefix('admin/emails')->group(function () {
        Route::get('templates', [EmailController::class, 'getTemplates']);
        Route::put('templates/{id}', [EmailController::class, 'updateTemplate']);
        Route::get('logs', [EmailController::class, 'getLogs']);
        Route::post('send-bulk', [EmailController::class, 'sendBulk']);
        Route::post('send-test', [EmailController::class, 'sendTest']);
        Route::post('preview', [EmailController::class, 'preview']);
        Route::get('students', [EmailController::class, 'getStudentsForEmail']);
    });

    // Academic Year Management
    Route::apiResource('admin/academic-years', AcademicYearController::class);
    Route::patch('admin/academic-years/{id}/make-current', [AcademicYearController::class, 'makeCurrent']);
});

// Super Admin only: System admins and staff management
Route::middleware(['auth:sanctum', 'superAdmin'])->group(function () {
    Route::apiResource('admin/system-admins', \App\Http\Controllers\AdminManagementController::class)->only(['index', 'store', 'destroy']);
});
