<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ActivityLogController extends Controller
{
    /**
     * Get all activity logs with filtering and sorting
     */
    public function index(Request $request): JsonResponse
    {
        $query = ActivityLog::with('performer:user_id,first_name,last_name,email');

        // Filter by entity type (match both simple names and legacy full class names)
        if ($request->has('entity_type')) {
            $entityType = $request->input('entity_type');
            $simpleToClass = [
                'track' => 'App\\Models\\Track',
                'module' => 'App\\Models\\Module',
                'student' => 'App\\Models\\User',
            ];
            if (isset($simpleToClass[$entityType])) {
                $query->where(function ($q) use ($entityType, $simpleToClass) {
                    $q->where('loggable_type', $entityType)
                        ->orWhere('loggable_type', $simpleToClass[$entityType]);
                });
            } else {
                $query->where('loggable_type', $entityType);
            }
        }

        // Filter by entity ID
        if ($request->has('entity_id')) {
            $query->where('loggable_id', $request->input('entity_id'));
        }

        // Filter by action
        if ($request->has('action')) {
            $query->where('action', $request->input('action'));
        }

        // Filter by performer
        if ($request->has('performed_by')) {
            $query->where('performed_by', $request->input('performed_by'));
        }

        // Search in description
        if ($request->has('search')) {
            $search = $request->input('search');
            $query->where('description', 'like', "%{$search}%");
        }

        // Date range filter
        if ($request->has('date_from')) {
            $query->whereDate('created_at', '>=', $request->input('date_from'));
        }
        if ($request->has('date_to')) {
            $query->whereDate('created_at', '<=', $request->input('date_to'));
        }

        // Filter by academic year
        if ($request->has('year_id')) {
            $query->where('year_id', $request->input('year_id'));
        }

        // Sorting
        $sortBy = $request->input('sort_by', 'created_at');
        $sortOrder = $request->input('sort_order', 'desc');
        $allowedSortFields = ['created_at', 'action', 'loggable_type'];
        if (! in_array($sortBy, $allowedSortFields)) {
            $sortBy = 'created_at';
        }
        $sortOrder = strtolower($sortOrder) === 'asc' ? 'asc' : 'desc';
        $query->orderBy($sortBy, $sortOrder);

        // Pagination
        $perPage = min(max((int) $request->input('per_page', 50), 1), 200);
        $logs = $query->paginate($perPage);

        // Transform loggable_type to simple names and add subject info for student logs
        /** @var \Illuminate\Pagination\LengthAwarePaginator $logs */
        $studentLogIds = $logs->getCollection()
            ->filter(fn ($l) => $this->simplifyEntityType($l->loggable_type) === 'student')
            ->pluck('loggable_id')
            ->unique()
            ->values();
        $studentNames = $studentLogIds->isNotEmpty()
            ? User::whereIn('user_id', $studentLogIds)->get()->keyBy('user_id')
            : collect();

        $transformedLogs = $logs->getCollection()->map(function ($log) use ($studentNames) {
            $log->loggable_type = $this->simplifyEntityType($log->loggable_type);
            if ($log->loggable_type === 'student' && isset($studentNames[$log->loggable_id])) {
                $u = $studentNames[$log->loggable_id];
                $log->subject_name = trim(($u->first_name ?? '').' '.($u->last_name ?? '')) ?: $u->email;
                $log->subject_email = $u->email;
            }

            return $log;
        });

        return response()->json([
            'data' => $transformedLogs,
            'meta' => [
                'current_page' => $logs->currentPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
                'last_page' => $logs->lastPage(),
            ],
        ]);
    }

    /**
     * Simplify entity type for frontend display
     */
    private function simplifyEntityType(?string $type): ?string
    {
        if (! $type) {
            return null;
        }

        // Map full class names to simple names
        $mapping = [
            'App\\Models\\Track' => 'track',
            'App\\Models\\Module' => 'module',
            'App\\Models\\User' => 'student',
            'enrollment_form' => 'enrollment_form',
            'system' => 'system',
        ];

        return $mapping[$type] ?? $type;
    }

    /**
     * Get available actions (for filtering)
     */
    public function getActions(): JsonResponse
    {
        $actions = ActivityLog::distinct()
            ->pluck('action')
            ->filter()
            ->values();

        return response()->json(['data' => $actions]);
    }
}
