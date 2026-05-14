<?php

namespace App\Http\Controllers;

use App\Models\Note;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class NoteController extends Controller
{
    /**
     * Get all notes with filtering and sorting
     */
    public function index(Request $request): JsonResponse
    {
        $query = Note::with([
            'creator:user_id,first_name,last_name,email',
            'notable', // student/module/track model for display purposes
        ]);

        // Filter by entity type
        if ($request->has('entity_type')) {
            $entityType = $request->input('entity_type');
            if ($entityType === 'general') {
                $query->general();
            } else {
                $query->forEntity($entityType, $request->input('entity_id'));
            }
        }

        // Filter by category
        if ($request->has('category')) {
            $query->byCategory($request->input('category'));
        }

        // Filter by tag
        if ($request->has('tag')) {
            $query->withTag($request->input('tag'));
        }

        // Filter by importance
        if ($request->has('important')) {
            if ($request->input('important') === 'true') {
                $query->important();
            } elseif ($request->input('important') === 'false') {
                $query->where('is_important', false);
            }
        }

        // Search in content
        if ($request->has('search')) {
            $search = $request->input('search');
            $query->where('content', 'like', "%{$search}%");
        }

        // Filter by academic year
        if ($request->has('year_id')) {
            $query->forYear($request->input('year_id'));
        }

        // Sorting (allowlist to prevent SQL injection via sort field)
        $allowedSortFields = ['created_at', 'updated_at', 'content', 'is_important', 'notable_type'];
        $sortBy = $request->input('sort_by', 'created_at');
        if (! in_array($sortBy, $allowedSortFields)) {
            $sortBy = 'created_at';
        }
        $sortOrder = strtolower($request->input('sort_order', 'desc')) === 'asc' ? 'asc' : 'desc';
        $query->orderBy($sortBy, $sortOrder);

        // Pagination
        $perPage = min(max((int) $request->input('per_page', 50), 1), 200);
        $notes = $query->paginate($perPage);

        return response()->json([
            'data' => $notes->items(),
            'meta' => [
                'current_page' => $notes->currentPage(),
                'per_page' => $notes->perPage(),
                'total' => $notes->total(),
                'last_page' => $notes->lastPage(),
            ],
        ]);
    }

    /**
     * Get notes for a specific entity
     */
    public function getEntityNotes(Request $request, string $entityType, string $entityId): JsonResponse
    {
        $notes = Note::forEntity($entityType, $entityId)
            ->with([
                'creator:user_id,first_name,last_name,email',
                'notable',
            ])
            ->orderBy('is_important', 'desc')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json(['data' => $notes]);
    }

    /**
     * Store a new note
     */
    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'entity_type' => 'required|in:student,module,track,general',
            'entity_id' => 'nullable|string', // Required unless entity_type is 'general'
            'content' => 'required|string|max:10000',
            'tags' => 'nullable|array',
            'tags.*' => 'string|max:50',
            'category' => 'nullable|string|max:100',
            'is_important' => 'boolean',
            'year_id' => 'nullable|exists:academic_years,year_id',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        // Validate entity_id is provided unless general
        if ($request->input('entity_type') !== 'general' && ! $request->has('entity_id')) {
            return response()->json(['errors' => ['entity_id' => ['Entity ID is required for non-general notes']]], 422);
        }

        // Try to get authenticated user, but allow unauthenticated requests
        $user = $request->user();
        $createdBy = $user ? $user->user_id : null;

        // Resolve year_id: use provided value, or fall back to current academic year
        $yearId = $request->input('year_id')
            ?: DB::table('academic_years')->where('is_current', true)->value('year_id');

        $note = Note::create([
            'notable_type' => $request->input('entity_type'),
            'notable_id' => $request->input('entity_type') === 'general' ? null : $request->input('entity_id'),
            'year_id' => $yearId,
            'created_by' => $createdBy,
            'content' => $request->input('content'),
            'tags' => $request->input('tags', []),
            'category' => $request->input('category'),
            'is_important' => $request->input('is_important', false),
        ]);

        $note->load('creator:user_id,first_name,last_name,email');

        return response()->json(['data' => $note], 201);
    }

    /**
     * Update a note
     */
    public function update(Request $request, $noteId): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'content' => 'required|string|max:10000',
            'tags' => 'nullable|array',
            'tags.*' => 'string|max:50',
            'category' => 'nullable|string|max:100',
            'is_important' => 'boolean',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $note = Note::findOrFail($noteId);

        $note->update([
            'content' => $request->input('content'),
            'tags' => $request->input('tags', $note->tags ?? []),
            'category' => $request->input('category', $note->category),
            'is_important' => $request->input('is_important', $note->is_important),
        ]);

        $note->load('creator:user_id,first_name,last_name,email');

        return response()->json(['data' => $note]);
    }

    /**
     * Delete a note (only creator can delete)
     */
    public function destroy(Request $request, $noteId): JsonResponse
    {
        $note = Note::findOrFail($noteId);

        // Check if user is authenticated and is the creator
        $user = $request->user();
        if (! $user || ($note->created_by && $note->created_by !== $user->user_id)) {
            return response()->json(['message' => 'Only the creator can delete this note'], 403);
        }

        $note->delete();

        return response()->json(['message' => 'Note deleted successfully']);
    }

    /**
     * Get available categories
     */
    public function getCategories(): JsonResponse
    {
        $categories = Note::whereNotNull('category')
            ->distinct()
            ->pluck('category')
            ->filter()
            ->values();

        return response()->json(['data' => $categories]);
    }

    /**
     * Get available tags
     */
    public function getTags(): JsonResponse
    {
        $tags = Note::whereNotNull('tags')
            ->get()
            ->pluck('tags')
            ->flatten()
            ->unique()
            ->values();

        return response()->json(['data' => $tags]);
    }
}
