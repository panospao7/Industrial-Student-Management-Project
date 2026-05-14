<?php

namespace App\Http\Controllers;

use App\Mail\GenericTemplateMail;
use App\Models\ActivityLog;
use App\Models\EmailTemplate;
use App\Models\Module;
use App\Models\ModuleType;
use App\Models\Track;
use App\Models\TrackSelectionRule;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class FormConfigurationController extends Controller
{
    /**
     * Get configuration for all tracks (Admin view).
     * Includes both ACTIVE (pivot) and DRAFT (json) configurations.
     */
    public function getAllTrackConfigs()
    {
        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        $tracks = Track::with(['modules' => function ($query) use ($currentYearId) {
            $query->wherePivot('year_id', $currentYearId)
                ->withPivot(['semester', 'is_selectable', 'module_type_id', 'selection_group']);
        }, 'selectionRules' => function ($query) use ($currentYearId) {
            $query->where('year_id', $currentYearId);
        }])
            ->where('is_active', true)
            ->get();

        // Get Type IDs for filtering
        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

        // Transform data
        $data = $tracks->map(function ($track) use ($coreTypeId, $optionalTypeId) {
            $track->has_draft = ! empty($track->draft_configuration);

            // Include selection rules in response
            /** @var \Illuminate\Database\Eloquent\Collection $selectionRules */
            $selectionRules = $track->selectionRules;
            $track->selection_rules = $selectionRules->map(function ($rule) {
                /** @var \App\Models\TrackSelectionRule $rule */
                return [
                    'id' => $rule->rule_id,
                    'selection_group' => $rule->selection_group,
                    'min_required' => $rule->min_required,
                    'rule_description' => $rule->rule_description,
                ];
            })->toArray();

            // Separate modules
            $track->core_modules = $track->modules->filter(function ($module) use ($coreTypeId) {
                return $module->pivot->module_type_id == $coreTypeId;
            })->values();

            $track->optional_modules = $track->modules->filter(function ($module) use ($optionalTypeId) {
                return $module->pivot->module_type_id == $optionalTypeId;
            })->values();

            unset($track->modules, $track->selectionRules); // Clean up

            return $track;
        });

        return response()->json([
            'success' => true,
            'data' => $data,
        ]);
    }

    /**
     * Get configuration for a single track (Admin view).
     */
    public function getTrackConfig($trackId)
    {
        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        $track = Track::with(['modules' => function ($query) use ($currentYearId) {
            $query->wherePivot('year_id', $currentYearId)
                ->withPivot(['semester', 'is_selectable', 'module_type_id', 'selection_group']);
        }, 'selectionRules' => function ($query) use ($currentYearId) {
            $query->where('year_id', $currentYearId);
        }])
            ->where('is_active', true)
            ->findOrFail($trackId);

        // Get Type IDs for filtering
        $coreTypeId = ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
        $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

        $track->has_draft = ! empty($track->draft_configuration);

        // Separate modules
        $track->core_modules = $track->modules->filter(function ($module) use ($coreTypeId) {
            return $module->pivot->module_type_id == $coreTypeId;
        })->values();

        $track->optional_modules = $track->modules->filter(function ($module) use ($optionalTypeId) {
            return $module->pivot->module_type_id == $optionalTypeId;
        })->values();

        unset($track->modules);

        return response()->json([
            'success' => true,
            'data' => $track,
        ]);
    }

    /**
     * Get Common Modules (Global).
     * Note: "Common" status is global via ModuleType, but assignment to tracks is per-year.
     * We just list modules that ARE common.
     */
    public function getCommonModules()
    {
        // 1. Get the ID for 'COMMON_ALL'
        $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');

        if (! $commonTypeId) {
            return response()->json(['success' => true, 'data' => []]);
        }

        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        // 2. Fetch modules that are linked as COMMON_ALL to any track IN CURRENT YEAR
        $modules = Module::whereIn('module_id', function ($query) use ($commonTypeId, $currentYearId) {
            $query->select('module_id')
                ->from('track_modules')
                ->where('module_type_id', $commonTypeId)
                ->where('year_id', $currentYearId);
        })->get();

        return response()->json(['success' => true, 'data' => $modules]);
    }

    /**
     * Update draft configuration for a track (save to JSON column without publishing).
     */
    public function updateTrackDraft(Request $request, $trackId)
    {
        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        $rawModules = $request->input('modules', []);
        $minRequired = $request->input('min_required');

        $track = Track::findOrFail($trackId);

        // Handle modules - could be array or null
        $newModules = is_array($rawModules) ? $rawModules : [];

        // Filter out invalid module entries
        $newModules = array_filter($newModules, function ($m) {
            return isset($m['module_id']) && is_numeric($m['module_id']);
        });
        $newModules = array_values($newModules);

        // Validate min_required against available optional modules if provided
        $minRequired = $request->input('min_required');
        if ($minRequired !== null && $minRequired !== '') {
            $minRequired = (int) $minRequired;
            $optionalTypeId = ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id');

            // Get all optional module IDs for this track
            $allOptionalIds = DB::table('track_modules')
                ->where('track_id', $trackId)
                ->where('year_id', $currentYearId)
                ->where('module_type_id', $optionalTypeId)
                ->pluck('module_id')
                ->toArray();

            // Calculate available after draft: use draft value if present, otherwise use published
            $availableOptionals = 0;
            $draftModuleIds = array_column($newModules, 'module_id');

            foreach ($allOptionalIds as $optId) {
                // Find this module in the draft
                $draftEntry = null;
                foreach ($newModules as $m) {
                    if ($m['module_id'] == $optId) {
                        $draftEntry = $m;
                        break;
                    }
                }

                if ($draftEntry !== null) {
                    // Use draft's is_selectable value
                    $isSelectable = ! empty($draftEntry['is_selectable']) || $draftEntry['is_selectable'] === 1 || $draftEntry['is_selectable'] === true;
                    if ($isSelectable) {
                        $availableOptionals++;
                    }
                } else {
                    // Not in draft - use published value
                    $published = DB::table('track_modules')
                        ->where('track_id', $trackId)
                        ->where('year_id', $currentYearId)
                        ->where('module_id', $optId)
                        ->where('is_selectable', true)
                        ->exists();
                    if ($published) {
                        $availableOptionals++;
                    }
                }
            }

            if ($minRequired > $availableOptionals) {
                return response()->json([
                    'success' => false,
                    'message' => 'Not enough optional modules available',
                    'errors' => [
                        'min_required' => "You set {$minRequired} mandatory modules, but only {$availableOptionals} optional modules are marked as 'Available'. Either mark more modules as available or reduce the mandatory count.",
                    ],
                ], 422);
            }

            // Check if there are existing submissions for this track/year
            $existingSubmissions = DB::table('student_module_preferences')
                ->where('track_id', $trackId)
                ->where('year_id', $currentYearId)
                ->exists();

            if ($existingSubmissions) {
                // Get current min_required
                $currentRule = TrackSelectionRule::where('track_id', $trackId)
                    ->where('year_id', $currentYearId)
                    ->first();
                $oldMinRequired = $currentRule ? $currentRule->min_required : 0;

                // If trying to increase the mandatory count, warn the admin
                if ($minRequired > $oldMinRequired) {
                    return response()->json([
                        'success' => false,
                        'message' => 'Cannot change mandatory modules',
                        'errors' => [
                            'min_required' => "Students have already submitted their preferences for this track. You cannot increase mandatory modules from {$oldMinRequired} to {$minRequired}. To change this, you must first reset all student submissions for this track.",
                        ],
                    ], 422);
                }
            }

            // Update selection rule
            TrackSelectionRule::updateOrCreate(
                ['track_id' => $trackId, 'year_id' => $currentYearId, 'selection_group' => 1],
                ['min_required' => $minRequired, 'rule_description' => "Must select {$minRequired} optional module(s)"]
            );
        }

        // Save draft configuration to JSON column (can be empty or partial)
        $track->draft_configuration = $newModules;
        $track->save();

        // SEMESTER CONFLICT PREVENTION: If any module's semester was updated here,
        // aggressively sync it to all other tracks that currently have a draft for that module.
        // This ensures the Form Configuration acts as a strict "Source of Truth".
        if (! empty($newModules)) {
            $updatedSemesters = [];
            foreach ($newModules as $mod) {
                if (! empty($mod['semester'])) {
                    $updatedSemesters[$mod['module_id']] = $mod['semester'];
                }
            }

            if (! empty($updatedSemesters)) {
                $otherTracks = Track::where('track_id', '!=', $trackId)
                    ->whereNotNull('draft_configuration')
                    ->get();

                foreach ($otherTracks as $otherTrack) {
                    $draftChanged = false;
                    $otherDraft = $otherTrack->draft_configuration;

                    if (is_array($otherDraft)) {
                        foreach ($otherDraft as &$otherMod) {
                            $modId = $otherMod['module_id'];
                            if (isset($updatedSemesters[$modId]) && $otherMod['semester'] !== $updatedSemesters[$modId]) {
                                $otherMod['semester'] = $updatedSemesters[$modId];
                                $draftChanged = true;
                            }
                        }

                        if ($draftChanged) {
                            $otherTrack->draft_configuration = $otherDraft;
                            $otherTrack->save();
                        }
                    }
                }
            }
        }

        // Log activity
        ActivityLog::log(
            'track',
            $trackId,
            'draft_updated',
            "Updated draft configuration for track '{$track->track_name}'",
            [
                'track_id' => $trackId,
                'track_name' => $track->track_name,
                'modules_count' => count($track->draft_configuration ?? []),
            ],
            auth()->id()
        );

        return response()->json([
            'success' => true,
            'message' => 'Draft configuration saved successfully.',
        ]);
    }

    /**
     * Update a common module's settings.
     */
    public function updateCommonModule(Request $request, $moduleId)
    {
        $validated = $request->validate([
            'semester' => 'sometimes|string',
            'is_active' => 'sometimes|boolean',
        ]);

        $module = Module::findOrFail($moduleId);

        // Verify this is a common module
        $commonTypeId = ModuleType::where('type_name', ModuleType::COMMON_ALL)->value('type_id');
        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        $isCommon = DB::table('track_modules')
            ->where('module_id', $moduleId)
            ->where('module_type_id', $commonTypeId)
            ->where('year_id', $currentYearId)
            ->exists();

        if (! $isCommon) {
            return response()->json([
                'success' => false,
                'message' => 'Module is not a common module for the current year.',
            ], 400);
        }

        $module->update($validated);

        // Log activity
        ActivityLog::log(
            'module',
            $moduleId,
            'updated',
            "Updated common module '{$module->module_name}'",
            [
                'module_id' => $moduleId,
                'module_name' => $module->module_name,
                'changes' => $validated,
            ],
            auth()->id()
        );

        return response()->json([
            'success' => true,
            'message' => 'Common module updated successfully.',
            'data' => $module,
        ]);
    }

    /**
     * Publish Configuration for a track (Draft -> Active).
     */
    public function publishTrack(Request $request, $trackId)
    {
        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        // Load track with modules for current year validation
        $track = Track::with(['modules' => function ($query) use ($currentYearId) {
            $query->wherePivot('year_id', $currentYearId);
        }])->findOrFail($trackId);

        if (empty($track->draft_configuration)) {
            return response()->json(['success' => false, 'message' => 'No draft to publish.'], 400);
        }

        // Detect changes (using current year modules)
        $typeChanges = $this->detectModuleTypeChanges($track); // Assuming helper uses $track->modules which is now filtered

        // Check form status... (keep existing logic)
        $formStatus = DB::table('system_configuration')
            ->where('config_key', 'enrollment_status')
            ->value('config_value') ?? 'closed';

        // Check submissions... (should filter by year ideally, but submissions table has year_id?
        // student_track_preferences table should have year_id now?)
        // Migration plan for 'Academic Year' task added year_id to preferences.
        // Assuming current preferences are for current year.
        $hasSubmissions = DB::table('student_track_preferences')
            ->where('track_id', $trackId)
            ->where('status', 'submitted')
            ->where('year_id', $currentYearId) // SAFETY: only check this year's submissions
            ->exists();

        $warnings = [];
        if (! empty($typeChanges) && ($formStatus === 'open' || $hasSubmissions)) {
            $warnings[] = [
                'type' => 'module_type_change',
                'changes' => $typeChanges,
                'form_is_open' => $formStatus === 'open',
                'has_submissions' => $hasSubmissions,
            ];
        }

        DB::beginTransaction();
        try {
            foreach ($track->draft_configuration as $moduleConfig) {
                // Validate that module exists in track (for current year)
                if (! $track->modules->contains('module_id', $moduleConfig['module_id'])) {
                    throw new \Exception("Module {$moduleConfig['module_id']} not found in track {$track->track_id} for current year");
                }

                // Update pivot using strict DB update to ensure year_id
                $exists = DB::table('track_modules')
                    ->where('track_id', $trackId)
                    ->where('module_id', $moduleConfig['module_id'])
                    ->where('year_id', $currentYearId)
                    ->exists();

                if ($exists) {
                    DB::table('track_modules')
                        ->where('track_id', $trackId)
                        ->where('module_id', $moduleConfig['module_id'])
                        ->where('year_id', $currentYearId)
                        ->update([
                            'semester' => $moduleConfig['semester'],
                            'is_selectable' => $moduleConfig['is_selectable'],
                        ]);
                } else {
                    // Safety fallback: if module somehow isn't in track_modules already
                    $module = Module::findOrFail($moduleConfig['module_id']);
                    // Ideally we'd know its type, assuming core if not provided
                    $typeId = $moduleConfig['module_type_id'] ?? ModuleType::where('type_name', ModuleType::CORE)->value('type_id');
                    DB::table('track_modules')->insert([
                        'track_id' => $trackId,
                        'module_id' => $moduleConfig['module_id'],
                        'year_id' => $currentYearId,
                        'module_type_id' => $typeId,
                        'semester' => $moduleConfig['semester'],
                        'is_selectable' => $moduleConfig['is_selectable'],
                    ]);
                }
            }

            // NOTE: We no longer delete modules not in draft
            // Modules should remain in track_modules unless explicitly removed
            // The draft represents CHANGES to existing modules, not the complete list

            $draftModulesCount = count($track->draft_configuration);

            // Clear draft after publish
            $track->draft_configuration = null;
            $track->save();

            DB::commit();

            // Log activity
            ActivityLog::log(
                'track',
                $trackId,
                'published',
                "Published draft configuration for track '{$track->track_name}' (Year {$currentYearId})",
                [
                    'track_id' => $trackId,
                    'track_name' => $track->track_name,
                    'modules_count' => $draftModulesCount,
                    'year_id' => $currentYearId,
                ],
                auth()->id()
            );

            return response()->json([
                'success' => true,
                'message' => 'Configuration published.',
                'warnings' => $warnings,
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Publish error: '.$e->getMessage());

            return response()->json([
                'success' => false,
                'message' => config('app.debug') ? 'Failed to publish: '.$e->getMessage() : 'Failed to publish configuration.',
            ], 500);
        }
    }

    /**
     * Detect module type changes between published and draft configurations.
     */
    private function detectModuleTypeChanges($track)
    {
        $changes = [];

        // Get current published modules indexed by module_id
        $publishedModules = $track->modules->keyBy('module_id');

        // Get draft modules
        $draftModules = collect($track->draft_configuration)->keyBy('module_id');

        foreach ($draftModules as $moduleId => $draftModule) {
            $publishedModule = $publishedModules->get($moduleId);

            // Only check for type changes if module_type_id is present in draft
            // (Drafts may only contain semester/selectable changes without type changes)
            if ($publishedModule && isset($draftModule['module_type_id'])) {
                $oldTypeId = $publishedModule->pivot->module_type_id;
                $newTypeId = $draftModule['module_type_id'];

                if ((int) $oldTypeId !== (int) $newTypeId) {
                    $oldType = ModuleType::find($oldTypeId);
                    $newType = ModuleType::find($newTypeId);

                    $changes[] = [
                        'module_id' => $moduleId,
                        'module_name' => $publishedModule->module_name,
                        'old_type' => $oldType ? $oldType->type_name : 'UNKNOWN',
                        'new_type' => $newType ? $newType->type_name : 'UNKNOWN',
                    ];
                }
            }
        }

        return $changes;
    }

    /**
     * Get the current form status.
     */
    public function getFormStatus()
    {
        $status = DB::table('system_configuration')
            ->where('config_key', 'enrollment_status')
            ->value('config_value') ?? 'closed';

        return response()->json(['status' => $status]);
    }

    /**
     * Toggle the global form status (Open/Close).
     */
    public function toggleFormStatus(Request $request)
    {
        $validated = $request->validate([
            'status' => 'required|in:open,closed',
            'notify_students' => 'boolean',
        ]);

        $status = $validated['status'];
        $notifyStudents = $validated['notify_students'] ?? false;

        // Get current status before updating (for activity log)
        $currentStatus = DB::table('system_configuration')
            ->where('config_key', 'enrollment_status')
            ->value('config_value') ?? 'closed';

        DB::beginTransaction();
        try {
            // Update system config status
            DB::table('system_configuration')
                ->where('config_key', 'enrollment_status')
                ->update(['config_value' => $status]);

            // IMPORTANT: Also update selection_open on current academic year
            // This keeps both flags in sync
            DB::table('academic_years')
                ->where('is_current', true)
                ->update(['selection_open' => ($status === 'open')]);

            // If closing, set closed_at timestamp
            if ($status === 'closed') {
                $existingClosedAt = DB::table('system_configuration')
                    ->where('config_key', 'enrollment_closed_at')
                    ->value('config_value');

                if (! $existingClosedAt) {
                    DB::table('system_configuration')
                        ->where('config_key', 'enrollment_closed_at')
                        ->update(['config_value' => now()->toDateTimeString()]);
                }
            } else {
                // If opening, clear closed_at
                DB::table('system_configuration')
                    ->where('config_key', 'enrollment_closed_at')
                    ->update(['config_value' => null]);
            }

            // Log activity (inside transaction so it rolls back together)
            ActivityLog::log(
                'enrollment_form',
                '',  // No specific entity ID for global form status
                $status === 'open' ? 'form_opened' : 'form_closed',
                'Enrollment form '.($status === 'open' ? 'opened' : 'closed'),
                [
                    'old_status' => $currentStatus,
                    'new_status' => $status,
                ],
                auth()->id()
            );

            DB::commit();
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('Error updating form status: '.$e->getMessage());

            return response()->json([
                'success' => false,
                'message' => 'Failed to update form status.',
            ], 500);
        }

        // Send email notifications if requested (after transaction committed)
        $emailsSent = 0;
        if ($notifyStudents) {
            $templateKey = $status === 'open' ? 'form_opened' : 'form_closed';
            $template = EmailTemplate::getByKey($templateKey);

            if ($template && $template->is_active) {
                // Get current academic year
                $yearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

                if ($yearId) {
                    // Get all active students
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
                                'student_name' => $student->first_name.' '.$student->last_name,
                                'student_email' => $student->email,
                            ];
                            $rendered = $template->render($data);

                            Mail::to($student->email)->send(new GenericTemplateMail(
                                $rendered['subject'],
                                $rendered['body'],
                                $student->first_name.' '.$student->last_name,
                                $student->email,
                                $templateKey
                            ));
                            $emailsSent++;
                        } catch (\Exception $e) {
                            Log::error('Failed to send form status email to '.$student->email.': '.$e->getMessage());
                        }
                    }
                }
            }
        }

        return response()->json([
            'success' => true,
            'status' => $status,
            'message' => 'Form status updated successfully.',
            'emails_sent' => $emailsSent,
        ]);
    }

    /**
     * Discard draft configuration for a track (revert to published state).
     */
    public function discardDraft($trackId)
    {
        $track = Track::findOrFail($trackId);

        if (empty($track->draft_configuration)) {
            return response()->json(['success' => false, 'message' => 'No draft to discard.'], 400);
        }

        $track->draft_configuration = null;
        $track->save();

        // Log activity
        ActivityLog::log(
            'track',
            $trackId,
            'draft_discarded',
            "Discarded draft configuration for track '{$track->track_name}'",
            [
                'track_id' => $trackId,
                'track_name' => $track->track_name,
            ],
            auth()->id()
        );

        return response()->json([
            'success' => true,
            'message' => 'Draft discarded. Reverted to published configuration.',
        ]);
    }

    /**
     * Validate tracks before opening the form.
     * Checks that all tracks have enough optional modules available.
     */
    public function validateForOpen()
    {
        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        $tracks = Track::with(['modules' => function ($query) use ($currentYearId) {
            $query->wherePivot('year_id', $currentYearId)
                ->withPivot(['semester', 'is_selectable', 'module_type_id', 'selection_group']);
        }, 'selectionRules' => function ($query) use ($currentYearId) {
            $query->where('year_id', $currentYearId);
        }])
            ->where('is_active', true)
            ->get();

        $errors = [];
        $warnings = [];

        foreach ($tracks as $track) {
            // Get optional modules that are selectable
            $optionalTypeId = \App\Models\ModuleType::where('type_name', \App\Models\ModuleType::OPTIONAL)->value('type_id');

            $availableOptionals = $track->modules->filter(function ($module) use ($optionalTypeId) {
                return $module->pivot->module_type_id == $optionalTypeId
                    && $module->pivot->is_selectable;
            })->count();

            // Get min_required from selection rules (group 1 only)
            $minRequired = $track->selectionRules->where('selection_group', 1)->sum('min_required');

            if ($minRequired > 0 && $availableOptionals < $minRequired) {
                $errors[] = [
                    'track_id' => $track->track_id,
                    'track_name' => $track->track_name,
                    'available' => $availableOptionals,
                    'required' => $minRequired,
                    'message' => "{$track->track_name} has only {$availableOptionals} optional module(s) available but requires {$minRequired} minimum.",
                ];
            }

            // Check for unpublished drafts
            if (! empty($track->draft_configuration)) {
                $warnings[] = [
                    'track_id' => $track->track_id,
                    'track_name' => $track->track_name,
                    'has_draft' => true,
                ];
            }
        }

        return response()->json([
            'success' => count($errors) === 0,
            'can_open' => count($errors) === 0,
            'errors' => $errors,
            'warnings' => $warnings,
            'message' => count($errors) > 0
                ? 'Cannot open form. Some tracks have insufficient optional modules.'
                : (count($warnings) > 0 ? 'Form can open, but there are unpublished drafts.' : 'All tracks validated.'),
        ]);
    }

    /**
     * Update selection rule (min_required) for a track
     */
    public function updateSelectionRule(Request $request, $trackId)
    {
        $request->validate([
            'min_required' => 'required|integer|min:0',
            'selection_group' => 'nullable|integer|min:1',
        ]);

        $currentYearId = DB::table('academic_years')->where('is_current', true)->value('year_id');

        $track = Track::find($trackId);
        if (! $track) {
            return response()->json(['message' => 'Track not found'], 404);
        }

        $minRequired = $request->input('min_required');
        $selectionGroup = $request->input('selection_group', 1);

        // Check optional modules count
        $optionalCount = DB::table('track_modules')
            ->where('track_id', $trackId)
            ->where('year_id', $currentYearId)
            ->where('module_type_id', ModuleType::where('type_name', ModuleType::OPTIONAL)->value('type_id'))
            ->count();

        if ($minRequired > $optionalCount) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => ['min_required' => "Cannot require {$minRequired} modules when only {$optionalCount} optional modules are available"],
            ], 422);
        }

        // Guard: if students have already submitted for this track/year, block increases to min_required
        $currentRule = TrackSelectionRule::where('track_id', $trackId)
            ->where('year_id', $currentYearId)
            ->where('selection_group', $selectionGroup)
            ->first();
        $oldMinRequired = $currentRule?->min_required ?? 0;

        if ($minRequired > $oldMinRequired) {
            $submissionCount = DB::table('student_module_preferences')
                ->where('track_id', $trackId)
                ->where('year_id', $currentYearId)
                ->distinct('user_id')
                ->count('user_id');

            if ($submissionCount > 0) {
                return response()->json([
                    'message' => 'Cannot increase mandatory modules',
                    'errors' => [
                        'min_required' => "Cannot increase min_required from {$oldMinRequired} to {$minRequired}: {$submissionCount} student(s) have already submitted preferences for this track. Reset their submissions first.",
                    ],
                    'affected_submissions' => $submissionCount,
                ], 422);
            }
        }

        // Update or create selection rule
        $rule = TrackSelectionRule::updateOrCreate(
            [
                'track_id' => $trackId,
                'year_id' => $currentYearId,
                'selection_group' => $selectionGroup,
            ],
            [
                'min_required' => $minRequired,
                'rule_description' => $minRequired > 0
                    ? "Must select {$minRequired} optional module(s)"
                    : 'No optional modules required',
            ]
        );

        ActivityLog::log(
            'track',
            (string) $trackId,
            'updated',
            "Updated selection rule for track '{$track->track_name}': min_required = {$minRequired}",
            ['min_required' => $minRequired],
            auth()->user()?->user_id
        );

        return response()->json([
            'success' => true,
            'message' => 'Selection rule updated successfully',
            'data' => [
                'id' => $rule->rule_id,
                'min_required' => $rule->min_required,
                'selection_group' => $rule->selection_group,
            ],
        ]);
    }
}
